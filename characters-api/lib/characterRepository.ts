import { randomUUID } from "node:crypto";
import { DeleteCommand, GetCommand, PutCommand, QueryCommand, UpdateCommand } from "@aws-sdk/lib-dynamodb";
import { docClient, tableName, withClasses } from "@dndcloud/core";
import type { CharacterData, CharacterPatch } from "./validation";

// Un personnage appartient à un utilisateur Cognito (claim "sub") : PK = USER#<sub>, SK = CHARACTER#<id>.
// Toutes les opérations sont scopées par PK, donc un utilisateur ne peut jamais lire ni modifier le
// personnage d'un autre, même en devinant son identifiant.
const USER_PREFIX = "USER#";
const CHARACTER_PREFIX = "CHARACTER#";

const keyOf = (ownerId: string, id: string) => ({ PK: `${USER_PREFIX}${ownerId}`, SK: `${CHARACTER_PREFIX}${id}` });

// Les anciens enregistrements (champs Class / Subclass / Level) sont présentés comme une classe unique ;
// le niveau d'aventurier `Level` est toujours calculé d'après les classes (voir withClasses)
// Les objets enregistrés avant les quantités (simple liste d'identifiants) comptent pour un exemplaire
const toCharacter = ({ PK, SK, ...character }: Record<string, unknown>) => ({
    id: (SK as string).slice(CHARACTER_PREFIX.length),
    ...withClasses(character),
    ...(Array.isArray(character.Items) && {
        Items: character.Items.map((item) => (typeof item === "string" ? { Id: item, Quantity: 1 } : item))
    })
});

// Plafond de personnages par utilisateur, pour limiter la taille de la base
export const MAX_CHARACTERS_PER_USER = 10;

const isConditionalCheckFailed = (error: unknown) => (error as Error)?.name === "ConditionalCheckFailedException";

// Liste les personnages d'un utilisateur. Seules les informations de résumé sont remontées pour garder
// le body léger : le détail complet est disponible via getCharacter.
export const listCharacters = async (ownerId: string) => {
    const items: Record<string, unknown>[] = [];
    let lastKey: Record<string, unknown> | undefined;

    do {
        const data = await docClient.send(new QueryCommand({
            TableName: tableName,
            KeyConditionExpression: "PK = :pk AND begins_with(SK, :prefix)",
            ProjectionExpression: "SK, #pName, #pClasses, #pClass, #pSubclass, #pSpecies, #pLevel, #pHitPoints, #pUpdatedAt",
            ExpressionAttributeNames: {
                "#pName": "Name",
                "#pClasses": "Classes",
                // Champs des personnages enregistrés avant le multiclassage
                "#pClass": "Class",
                "#pSubclass": "Subclass",
                "#pSpecies": "Species",
                "#pLevel": "Level",
                "#pHitPoints": "HitPoints",
                "#pUpdatedAt": "UpdatedAt"
            },
            ExpressionAttributeValues: { ":pk": `${USER_PREFIX}${ownerId}`, ":prefix": CHARACTER_PREFIX },
            ExclusiveStartKey: lastKey
        }));
        items.push(...(data.Items ?? []));
        lastKey = data.LastEvaluatedKey;
    } while (lastKey);

    return { count: items.length, characters: items.map(toCharacter) };
};

// Nombre de personnages d'un utilisateur (requête COUNT : aucun item n'est transféré)
export const countCharacters = async (ownerId: string) => {
    let total = 0;
    let lastKey: Record<string, unknown> | undefined;

    do {
        const data = await docClient.send(new QueryCommand({
            TableName: tableName,
            Select: "COUNT",
            KeyConditionExpression: "PK = :pk AND begins_with(SK, :prefix)",
            ExpressionAttributeValues: { ":pk": `${USER_PREFIX}${ownerId}`, ":prefix": CHARACTER_PREFIX },
            ExclusiveStartKey: lastKey
        }));
        total += data.Count ?? 0;
        lastKey = data.LastEvaluatedKey;
    } while (lastKey);

    return total;
};

export const getCharacter = async (ownerId: string, id: string) => {
    const data = await docClient.send(new GetCommand({ TableName: tableName, Key: keyOf(ownerId, id) }));
    return data.Item ? toCharacter(data.Item) : undefined;
};

export const createCharacter = async (ownerId: string, character: CharacterData) => {
    const id = randomUUID();
    const now = new Date().toISOString();
    const item = { ...keyOf(ownerId, id), ...character, CreatedAt: now, UpdatedAt: now };

    await docClient.send(new PutCommand({
        TableName: tableName,
        Item: item,
        ConditionExpression: "attribute_not_exists(PK)"
    }));

    return toCharacter(item);
};

// Mise à jour partielle : seuls les champs fournis sont modifiés, y compris à l'intérieur de
// Abilities / HitPoints (ex: { HitPoints: { Current: 5 } } ne touche ni Max ni Temporary).
// Retourne undefined si le personnage n'existe pas.
export const updateCharacter = async (ownerId: string, id: string, patch: CharacterPatch) => {
    const names: Record<string, string> = { "#UpdatedAt": "UpdatedAt" };
    const values: Record<string, unknown> = { ":UpdatedAt": new Date().toISOString() };
    const assignments = ["#UpdatedAt = :UpdatedAt"];
    const removals: string[] = [];

    // Les noms de champs viennent de la liste blanche de validatePatch : pas d'injection possible
    const assign = (path: string[], value: unknown) => {
        path.forEach((segment) => { names[`#${segment}`] = segment; });
        const placeholder = `:${path.join("_")}`;
        values[placeholder] = value;
        assignments.push(`${path.map((segment) => `#${segment}`).join(".")} = ${placeholder}`);
    };

    // Un personnage qui récupère des PV repart avec des jets contre la mort vierges ;
    // un personnage qui tombe à 0 PV perd sa concentration
    const changes: CharacterPatch = (patch.HitPoints?.Current ?? 0) > 0
        ? { ...patch, DeathSaves: { Successes: 0, Failures: 0 } }
        : patch.HitPoints?.Current === 0
            ? { ...patch, Concentration: false }
            : patch;

    for (const [field, value] of Object.entries(changes)) {
        if (field === "Classes") {
            assign([field], value);
            // Les champs d'avant le multiclassage ne doivent pas survivre à côté de la liste des classes
            for (const legacy of ["Class", "Subclass", "Level"]) {
                names[`#${legacy}`] = legacy;
                removals.push(`#${legacy}`);
            }
        } else if (field === "Abilities" || field === "HitPoints") {
            for (const [key, number] of Object.entries(value as Record<string, number>)) {
                assign([field, key], number);
            }
        } else {
            assign([field], value);
        }
    }

    try {
        const data = await docClient.send(new UpdateCommand({
            TableName: tableName,
            Key: keyOf(ownerId, id),
            UpdateExpression: `SET ${assignments.join(", ")}${removals.length > 0 ? ` REMOVE ${removals.join(", ")}` : ""}`,
            ConditionExpression: "attribute_exists(PK)",
            ExpressionAttributeNames: names,
            ExpressionAttributeValues: values,
            ReturnValues: "ALL_NEW"
        }));
        return toCharacter(data.Attributes!);
    } catch (error) {
        if (isConditionalCheckFailed(error)) return undefined;
        throw error;
    }
};

// Retourne false si le personnage n'existe pas
export const deleteCharacter = async (ownerId: string, id: string) => {
    try {
        await docClient.send(new DeleteCommand({
            TableName: tableName,
            Key: keyOf(ownerId, id),
            ConditionExpression: "attribute_exists(PK)"
        }));
        return true;
    } catch (error) {
        if (isConditionalCheckFailed(error)) return false;
        throw error;
    }
};
