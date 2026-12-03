import { DynamoDBClient, type DynamoDBClientConfig } from "@aws-sdk/client-dynamodb";
import { DynamoDBDocumentClient, ScanCommand, UpdateCommand } from "@aws-sdk/lib-dynamodb";
import { classesOf } from "../core/src/characterClasses";

// Rattrapage du multiclassage : convertit les personnages enregistrés avec `Class`, `Subclass` et `Level`
// en une liste `Classes` d'une seule classe, et supprime les anciens champs.
// Sans effet sur les personnages déjà convertis ; peut être relancé sans risque.
// Par défaut, simple simulation : ajouter --apply pour écrire.

const tableName = process.env.TABLE_NAME || "DnD_Companion";
const region = process.env.AWS_REGION || "eu-west-3";
const endpoint = process.env.DYNAMODB_ENDPOINT ?? "http://localhost:8000";
const apply = process.argv.includes("--apply");

const clientConfig: DynamoDBClientConfig = { region };
if (endpoint) {
    clientConfig.endpoint = endpoint;
    clientConfig.credentials = {
        accessKeyId: "fakeMyKeyId",
        secretAccessKey: "fakeSecretAccessKey"
    };
}

const docClient = DynamoDBDocumentClient.from(new DynamoDBClient(clientConfig));

async function main(): Promise<void> {
    console.log(`${apply ? "Migration" : "Simulation"} des personnages de "${tableName}" (région ${region}, endpoint ${endpoint || "AWS par défaut"})`);

    let migrated = 0;
    let skipped = 0;
    let lastKey: Record<string, unknown> | undefined;

    do {
        const page = await docClient.send(new ScanCommand({
            TableName: tableName,
            FilterExpression: "begins_with(SK, :prefix) AND attribute_not_exists(Classes)",
            ExpressionAttributeValues: { ":prefix": "CHARACTER#" },
            ExclusiveStartKey: lastKey
        }));
        lastKey = page.LastEvaluatedKey;

        for (const item of page.Items ?? []) {
            const classes = classesOf(item);
            const label = `${item.PK} ${item.SK} (${item.Name})`;

            if (!classes) {
                console.warn(`Ignoré, aucune classe : ${label}`);
                skipped++;
                continue;
            }

            console.log(`${apply ? "Converti" : "À convertir"} : ${label} → ${JSON.stringify(classes)}`);
            if (apply) {
                try {
                    await docClient.send(new UpdateCommand({
                        TableName: tableName,
                        Key: { PK: item.PK, SK: item.SK },
                        UpdateExpression: "SET #Classes = :classes REMOVE #Class, #Subclass, #Level",
                        // Ne touche pas un personnage modifié (donc déjà converti) depuis le scan
                        ConditionExpression: "attribute_exists(PK) AND attribute_not_exists(#Classes)",
                        ExpressionAttributeNames: { "#Classes": "Classes", "#Class": "Class", "#Subclass": "Subclass", "#Level": "Level" },
                        ExpressionAttributeValues: { ":classes": classes }
                    }));
                } catch (error) {
                    if ((error as Error).name !== "ConditionalCheckFailedException") throw error;
                    console.warn(`Ignoré, modifié entre-temps : ${label}`);
                    skipped++;
                    continue;
                }
            }
            migrated++;
        }
    } while (lastKey);

    console.log(`${migrated} personnage(s) ${apply ? "converti(s)" : "à convertir"}, ${skipped} ignoré(s).`);
    if (!apply && migrated > 0) console.log("Relancer avec --apply pour écrire.");
}

main().catch((error) => {
    console.error("Échec de la migration :", error);
    process.exit(1);
});
