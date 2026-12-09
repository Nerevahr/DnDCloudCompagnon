import type { APIGatewayProxyEventV2WithJWTAuthorizer, APIGatewayProxyStructuredResultV2 } from "aws-lambda";
import {
    successResponse,
    createdResponse,
    noContentResponse,
    badRequestResponse,
    unauthorizedResponse,
    notFoundResponse,
    errorResponse,
    forbiddenResponse,
    getUserId
} from "@dndcloud/core";
import { computeArmorClass } from "./lib/armorClass";
import { MAX_CHARACTERS_PER_USER, countCharacters, createCharacter, deleteCharacter, getCharacter, listCharacters, updateCharacter } from "./lib/characterRepository";
import { buildCharacterSelfLink } from "./lib/links";
import { proficiencyBonus } from "./lib/proficiency";
import { computeSavingThrows } from "./lib/savingThrows";
import { computeSkills } from "./lib/skills";
import { computeSpellcasting } from "./lib/spellcasting";
import type { CharacterData } from "./lib/validation";
import { validateNewCharacter, validatePatch } from "./lib/validation";

type Event = APIGatewayProxyEventV2WithJWTAuthorizer;
type Result = APIGatewayProxyStructuredResultV2;

export const lambdaHandler = async (event: Event): Promise<Result> => {
    // Identifiant Cognito de l'utilisateur (voir getUserId)
    const ownerId = getUserId(event);
    if (typeof ownerId !== "string" || !ownerId) {
        return unauthorizedResponse("Utilisateur non identifié");
    }

    const characterId = event.pathParameters?.id;
    const method = event.requestContext.http.method;

    if (!characterId) {
        if (method === "GET") return list(event, ownerId);
        if (method === "POST") return create(event, ownerId);
    } else {
        if (method === "GET") return get(event, ownerId, characterId);
        if (method === "PATCH") return update(event, ownerId, characterId);
        if (method === "DELETE") return remove(ownerId, characterId);
    }

    return { statusCode: 405, body: JSON.stringify({ error: `Méthode ${method} non supportée` }) };
};

// Représentation d'un personnage dans les réponses : champs stockés + valeurs dérivées (niveau d'aventurier, bonus de maîtrise,
// statistiques d'incantation, bonus des compétences et des jets de sauvegarde) calculées à chaque lecture + lien self
const present = async (event: Event, character: { id: string } & Record<string, unknown>) => {
    // Level est le niveau d'aventurier, somme des niveaux des classes (voir withClasses)
    const { Level, Classes, Abilities, SkillProficiencies, SkillExpertise, Equipment } = character as Partial<CharacterData> & { Level?: number };
    const hasClasses = typeof Level === "number" && Array.isArray(Classes) && Classes.length > 0;
    const spellcasting = hasClasses && Abilities ? computeSpellcasting(Classes, Abilities, Level) : undefined;

    return {
        ...character,
        // Remplace la valeur éventuellement stockée : la CA découle de l'équipement
        ...(Abilities && { ArmorClass: await computeArmorClass(Classes ?? [], Abilities, Equipment ?? {}) }),
        ...(typeof Level === "number" && { ProficiencyBonus: proficiencyBonus(Level) }),
        ...(hasClasses && Abilities && { SavingThrows: computeSavingThrows(Classes, Abilities, Level) }),
        ...(spellcasting && { Spellcasting: spellcasting }),
        ...(typeof Level === "number" && Abilities && { Skills: computeSkills(Abilities, Level, SkillProficiencies ?? [], SkillExpertise ?? []) }),
        _self: buildCharacterSelfLink(event, character.id)
    };
};

// Retourne le corps JSON de la requête, ou undefined s'il est absent ou invalide
const parseBody = (event: Event): unknown => {
    if (!event.body) return undefined;
    try {
        return JSON.parse(event.isBase64Encoded ? Buffer.from(event.body, "base64").toString("utf8") : event.body);
    } catch {
        return undefined;
    }
};

const list = async (event: Event, ownerId: string): Promise<Result> => {
    try {
        const { count, characters } = await listCharacters(ownerId);

        return successResponse({
            count,
            characters: characters.map((character) => ({
                ...character,
                _self: buildCharacterSelfLink(event, character.id)
            }))
        });
    } catch (error) {
        console.error("Erreur lors de la lecture de DynamoDB:", error);
        return errorResponse("Impossible de récupérer les personnages", error as Error);
    }
};

const get = async (event: Event, ownerId: string, characterId: string): Promise<Result> => {
    try {
        const character = await getCharacter(ownerId, characterId);

        if (!character) {
            return notFoundResponse(`Aucun personnage trouvé pour l'identifiant "${characterId}"`);
        }

        return successResponse(await present(event, character));
    } catch (error) {
        console.error("Erreur lors de la lecture de DynamoDB:", error);
        return errorResponse("Impossible de récupérer le personnage", error as Error);
    }
};

const create = async (event: Event, ownerId: string): Promise<Result> => {
    const validation = validateNewCharacter(parseBody(event));
    if (!validation.ok) {
        return badRequestResponse("Personnage invalide", validation.errors);
    }

    try {
        if (await countCharacters(ownerId) >= MAX_CHARACTERS_PER_USER) {
            return forbiddenResponse(`Limite de ${MAX_CHARACTERS_PER_USER} personnages atteinte : supprimez un personnage avant d'en créer un autre`);
        }

        const character = await createCharacter(ownerId, validation.value);
        const body = await present(event, character);

        return createdResponse(body, body._self);
    } catch (error) {
        console.error("Erreur lors de l'écriture dans DynamoDB:", error);
        return errorResponse("Impossible de créer le personnage", error as Error);
    }
};

const update = async (event: Event, ownerId: string, characterId: string): Promise<Result> => {
    const validation = validatePatch(parseBody(event));
    if (!validation.ok) {
        return badRequestResponse("Modification invalide", validation.errors);
    }
    if (Object.keys(validation.value).length === 0) {
        return badRequestResponse("Modification invalide", ["Aucun champ à modifier"]);
    }

    try {
        const character = await updateCharacter(ownerId, characterId, validation.value);

        if (!character) {
            return notFoundResponse(`Aucun personnage trouvé pour l'identifiant "${characterId}"`);
        }

        return successResponse(await present(event, character));
    } catch (error) {
        console.error("Erreur lors de l'écriture dans DynamoDB:", error);
        return errorResponse("Impossible de modifier le personnage", error as Error);
    }
};

const remove = async (ownerId: string, characterId: string): Promise<Result> => {
    try {
        const deleted = await deleteCharacter(ownerId, characterId);

        return deleted
            ? noContentResponse()
            : notFoundResponse(`Aucun personnage trouvé pour l'identifiant "${characterId}"`);
    } catch (error) {
        console.error("Erreur lors de la suppression dans DynamoDB:", error);
        return errorResponse("Impossible de supprimer le personnage", error as Error);
    }
};
