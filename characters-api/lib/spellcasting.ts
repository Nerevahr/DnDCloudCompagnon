import { normalizeForComparison, type CharacterClass } from "@dndcloud/core";
import { abilityModifier } from "./hitPoints";
import { proficiencyBonus } from "./proficiency";
import type { CharacterData } from "./validation";

type Ability = keyof CharacterData["Abilities"];

// Caractéristique d'incantation par classe (règles D&D 2024). Clés normalisées : sans accent, en minuscules.
// Barbare, Moine, Guerrier et Roublard n'incantent pas, sauf via certaines sous-classes (voir ci-dessous).
const SPELLCASTING_ABILITY_BY_CLASS: Record<string, Ability> = {
    barde: "Charisma",
    clerc: "Wisdom",
    druide: "Wisdom",
    ensorceleur: "Charisma",
    magicien: "Intelligence",
    occultiste: "Charisma",
    paladin: "Charisma",
    rodeur: "Wisdom"
};

// Sous-classes lanceuses de sorts de classes qui n'incantent pas autrement (Intelligence)
const SPELLCASTING_SUBCLASSES: Record<string, string> = {
    guerrier: "chevalier occulte",
    roublard: "escroc arcanique"
};


// Emplacements de sorts par niveau de personnage (règles D&D 2024) : tableau[niveau - 1][niveau de sort - 1].
const FULL_CASTER_SLOTS: number[][] = [
    [2], [3], [4, 2], [4, 3], [4, 3, 2], [4, 3, 3], [4, 3, 3, 1], [4, 3, 3, 2], [4, 3, 3, 3, 1], [4, 3, 3, 3, 2],
    [4, 3, 3, 3, 2, 1], [4, 3, 3, 3, 2, 1], [4, 3, 3, 3, 2, 1, 1], [4, 3, 3, 3, 2, 1, 1], [4, 3, 3, 3, 2, 1, 1, 1],
    [4, 3, 3, 3, 2, 1, 1, 1], [4, 3, 3, 3, 2, 1, 1, 1, 1], [4, 3, 3, 3, 3, 1, 1, 1, 1], [4, 3, 3, 3, 3, 2, 1, 1, 1],
    [4, 3, 3, 3, 3, 2, 2, 1, 1]
];
// Paladin et Rôdeur (demi-lanceurs)
const HALF_CASTER_SLOTS: number[][] = [
    [2], [2], [3], [3], [4, 2], [4, 2], [4, 3], [4, 3], [4, 3, 2], [4, 3, 2],
    [4, 3, 3], [4, 3, 3], [4, 3, 3, 1], [4, 3, 3, 1], [4, 3, 3, 2], [4, 3, 3, 2], [4, 3, 3, 3, 1], [4, 3, 3, 3, 1],
    [4, 3, 3, 3, 2], [4, 3, 3, 3, 2]
];
// Chevalier occulte et Escroc arcanique (tiers de lanceur) : l'incantation commence au niveau 3
const THIRD_CASTER_SLOTS: number[][] = [
    [], [], [2], [3], [3], [3], [4, 2], [4, 2], [4, 2], [4, 3],
    [4, 3], [4, 3], [4, 3, 2], [4, 3, 2], [4, 3, 2], [4, 3, 3], [4, 3, 3], [4, 3, 3], [4, 3, 3, 1], [4, 3, 3, 1]
];
// Occultiste (Magie de pacte) : [nombre d'emplacements, niveau de ces emplacements], tous du même niveau
const WARLOCK_PACT_SLOTS: [number, number][] = [
    [1, 1], [2, 1], [2, 2], [2, 2], [2, 3], [2, 3], [2, 4], [2, 4], [2, 5], [2, 5],
    [3, 5], [3, 5], [3, 5], [3, 5], [3, 5], [3, 5], [4, 5], [4, 5], [4, 5], [4, 5]
];

const SLOTS_BY_CLASS: Record<string, number[][]> = {
    barde: FULL_CASTER_SLOTS,
    clerc: FULL_CASTER_SLOTS,
    druide: FULL_CASTER_SLOTS,
    ensorceleur: FULL_CASTER_SLOTS,
    magicien: FULL_CASTER_SLOTS,
    paladin: HALF_CASTER_SLOTS,
    rodeur: HALF_CASTER_SLOTS
};

// Nombre total d'emplacements par niveau de sort, ex: { 1: 4, 2: 2 } (niveaux sans emplacement omis)
const slotsFor = (classKey: string, level: number): Record<number, number> => {
    if (classKey === "occultiste") {
        const [count, slotLevel] = WARLOCK_PACT_SLOTS[level - 1] ?? [0, 1];
        return { [slotLevel]: count };
    }

    const row = (SLOTS_BY_CLASS[classKey] ?? THIRD_CASTER_SLOTS)[level - 1] ?? [];
    return Object.fromEntries(row.map((count, index) => [index + 1, count]));
};

// Niveau de lanceur de sorts apporté par une classe au multiclassage (règles 2024) : tous les niveaux d'un
// lanceur complet, la moitié (arrondie au supérieur) d'un demi-lanceur, le tiers (arrondi à l'inférieur) d'un
// tiers de lanceur. La Magie de pacte de l'Occultiste est à part : ses emplacements s'ajoutent sans compter ici.
const casterLevelOf = (classKey: string, level: number): number => {
    if (classKey === "occultiste") return 0;
    const table = SLOTS_BY_CLASS[classKey];
    if (table === FULL_CASTER_SLOTS) return level;
    if (table === HALF_CASTER_SLOTS) return Math.ceil(level / 2);
    return Math.floor(level / 3);
};

// Emplacements d'un personnage qui incante avec plusieurs classes : table des lanceurs complets pour le niveau
// de lanceur combiné, plus les emplacements de Magie de pacte (ajoutés au niveau de sort correspondant).
const combinedSlots = (casters: readonly { key: string; level: number }[]): Record<number, number> => {
    const casterLevel = casters.reduce((total, { key, level }) => total + casterLevelOf(key, level), 0);
    const row = FULL_CASTER_SLOTS[Math.min(casterLevel, FULL_CASTER_SLOTS.length) - 1] ?? [];
    const slots: Record<number, number> = Object.fromEntries(row.map((count, index) => [index + 1, count]));

    for (const { key, level } of casters) {
        if (key === "occultiste") {
            for (const [slotLevel, count] of Object.entries(slotsFor(key, level))) {
                slots[Number(slotLevel)] = (slots[Number(slotLevel)] ?? 0) + count;
            }
        }
    }
    return slots;
};

export interface ClassSpellcasting {
    Class: string;
    Ability: Ability;
    Modifier: number;
    SaveDC: number;
    AttackBonus: number;
}

export interface Spellcasting {
    // Statistiques de la première classe qui incante (voir ByClass pour les autres)
    Ability: Ability;
    Modifier: number;
    SaveDC: number;
    AttackBonus: number;
    SpellSlots: Record<number, number>;
    // Présent seulement si plusieurs classes incantent : leurs statistiques respectives
    ByClass?: ClassSpellcasting[];
}

// Caractéristique d'incantation d'une classe (ou de sa sous-classe), undefined si elle n'incante pas
const abilityOfClass = ({ Name, Subclass }: CharacterClass): Ability | undefined => {
    const classKey = normalizeForComparison(Name);
    return SPELLCASTING_ABILITY_BY_CLASS[classKey]
        ?? (normalizeForComparison(Subclass).includes(SPELLCASTING_SUBCLASSES[classKey] ?? "\0") ? "Intelligence" : undefined);
};

// Statistiques d'incantation, ou undefined si aucune classe (ni sous-classe) n'incante.
// DD de sauvegarde des sorts = 8 + bonus de maîtrise + modificateur de la caractéristique d'incantation ;
// bonus d'attaque des sorts = bonus de maîtrise + ce modificateur. Le bonus de maîtrise dépend du niveau
// d'aventurier. Avec une seule classe lanceuse, ses emplacements viennent de sa propre table, selon son niveau ;
// avec plusieurs, de la règle de multiclassage (voir combinedSlots).
export const computeSpellcasting = (
    classes: readonly CharacterClass[],
    abilities: CharacterData["Abilities"],
    level: number
): Spellcasting | undefined => {
    const proficiency = proficiencyBonus(level);
    const casters = classes.flatMap((characterClass) => {
        const ability = abilityOfClass(characterClass);
        if (!ability) return [];

        const modifier = abilityModifier(abilities[ability]);
        return [{
            key: normalizeForComparison(characterClass.Name),
            level: characterClass.Level,
            stats: {
                Class: characterClass.Name,
                Ability: ability,
                Modifier: modifier,
                SaveDC: 8 + proficiency + modifier,
                AttackBonus: proficiency + modifier
            }
        }];
    });

    if (casters.length === 0) {
        return undefined;
    }

    const { Class: _class, ...primary } = casters[0].stats;

    return {
        ...primary,
        SpellSlots: casters.length === 1 ? slotsFor(casters[0].key, casters[0].level) : combinedSlots(casters),
        ...(casters.length > 1 && { ByClass: casters.map(({ stats }) => stats) })
    };
};
