import { GetCommand } from "@aws-sdk/lib-dynamodb";
import { docClient, tableName, normalizeForComparison, type CharacterClass } from "@dndcloud/core";
import { abilityModifier } from "./hitPoints";
import type { CharacterData, Equipment } from "./validation";

const SHIELD_BONUS = 2;
// Bonus de Dextérité maximal par catégorie d'armure (clés normalisées) ; catégorie inconnue ou légère : sans limite
const MAX_DEXTERITY_BONUS: Record<string, number> = { intermediaire: 2, lourde: 0 };

interface EquippedItem {
    Type?: string;
    ArmorCategory?: string;
    BaseArmorClass?: number;
}

const getItem = async (id: string | undefined): Promise<EquippedItem | undefined> => {
    if (!id) return undefined;
    const data = await docClient.send(new GetCommand({ TableName: tableName, Key: { PK: `ITEM#${id}`, SK: "METADATA" } }));
    return data.Item;
};

// Classe d'armure (règles D&D 2024) d'après l'armure portée, la Dextérité et le bouclier. Sans armure : 10 + Dextérité,
// ou la Défense sans armure du Barbare (+ Constitution) et du Moine (+ Sagesse, seulement sans bouclier).
export const computeArmorClass = async (
    classes: readonly CharacterClass[],
    abilities: CharacterData["Abilities"],
    equipment: Equipment
): Promise<number> => {
    const [armor, offHand] = await Promise.all([getItem(equipment.Armor), getItem(equipment.OffHand)]);
    const dexterity = abilityModifier(abilities.Dexterity);
    const shield = offHand?.Type === "Bouclier" ? SHIELD_BONUS : 0;

    if (armor?.BaseArmorClass !== undefined) {
        const maxDexterity = MAX_DEXTERITY_BONUS[normalizeForComparison(armor.ArmorCategory ?? "")] ?? Infinity;
        // Une armure lourde ignore la Dextérité, y compris un malus
        return armor.BaseArmorClass + (maxDexterity === 0 ? 0 : Math.min(dexterity, maxDexterity)) + shield;
    }

    const names = classes.map(({ Name }) => normalizeForComparison(Name));
    const unarmoredBonuses = [
        0,
        ...(names.includes("barbare") ? [abilityModifier(abilities.Constitution)] : []),
        ...(names.includes("moine") && !shield ? [abilityModifier(abilities.Wisdom)] : [])
    ];
    return 10 + dexterity + Math.max(...unarmoredBonuses) + shield;
};
