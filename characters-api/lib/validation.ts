import { normalizeForComparison, type CharacterClass } from "@dndcloud/core";
import { computeMaxHitPoints } from "./hitPoints";
import { SKILL_KEYS } from "./skills";

export const ABILITIES = ["Strength", "Dexterity", "Constitution", "Intelligence", "Wisdom", "Charisma"] as const;
export const SPELL_LEVELS = ["1", "2", "3", "4", "5", "6", "7", "8", "9"] as const;
export const HIT_POINT_FIELDS = ["Current", "Max", "Temporary"] as const;
export const DEATH_SAVE_FIELDS = ["Successes", "Failures"] as const;
export const BOOLEAN_FIELDS = ["Concentration", "HeroicInspiration", "BonusHeroicInspiration"] as const;

// Une ligne d'inventaire : un objet du compendium (slug) et le nombre d'exemplaires possédés
export interface InventoryItem {
    Id: string;
    Quantity: number;
}

// Emplacements d'équipement : l'identifiant d'un objet par emplacement, absent = emplacement vide
export const EQUIPMENT_SLOTS = ["Armor", "MainHand", "OffHand"] as const;
export type Equipment = Partial<Record<typeof EQUIPMENT_SLOTS[number], string>>;

export interface CharacterData {
    Name: string;
    // Classes du personnage, chacune avec son propre niveau et sa sous-classe. Le niveau d'aventurier
    // (somme des niveaux des classes) est calculé à la lecture, il n'est pas stocké.
    Classes: CharacterClass[];
    Species: string;
    Background: string;
    Abilities: Record<typeof ABILITIES[number], number>;
    HitPoints: Record<typeof HIT_POINT_FIELDS[number], number>;
    // Jets de sauvegarde contre la mort, toujours remplacés en entier ; remis à zéro quand les PV remontent
    DeathSaves: Record<typeof DEATH_SAVE_FIELDS[number], number>;
    // États de jeu : concentration sur un sort, inspiration héroïque et inspiration héroïque bonus
    Concentration: boolean;
    HeroicInspiration: boolean;
    BonusHeroicInspiration: boolean;
    ArmorClass: number;
    Notes: string;
    // Pièces d'or, avec au plus 2 décimales (les centièmes sont des pièces d'argent et de cuivre)
    Gold: number;
    // Identifiants (slugs) de ressources du compendium : sorts, dons
    // Compétences maîtrisées / avec expertise (clés de SKILL_ABILITIES, ex: "Survival")
    SkillProficiencies: string[];
    SkillExpertise: string[];
    Spells: string[];
    // Emplacements de sorts dépensés par niveau de sort ("1" à "9") ; absent = aucun dépensé
    SpellSlotsUsed: Partial<Record<typeof SPELL_LEVELS[number], number>>;
    Feats: string[];
    Items: InventoryItem[];
    // Toujours remplacé en entier lors d'une modification. Le type des objets (armure, arme, bouclier)
    // est filtré par le client : cette API ne lit pas le compendium.
    Equipment: Equipment;
}

// Mise à jour partielle : chaque champ est optionnel, y compris à l'intérieur de Abilities / HitPoints
export type CharacterPatch = {
    [K in keyof CharacterData]?: CharacterData[K] extends Record<string, number> ? Partial<CharacterData[K]> : CharacterData[K];
};

export type ValidationResult<T> = { ok: true; value: T } | { ok: false; errors: string[] };

export const DEFAULT_CHARACTER: Omit<CharacterData, "Name" | "Classes"> = {
    Species: "",
    Background: "",
    Abilities: { Strength: 10, Dexterity: 10, Constitution: 10, Intelligence: 10, Wisdom: 10, Charisma: 10 },
    HitPoints: { Current: 0, Max: 0, Temporary: 0 },
    DeathSaves: { Successes: 0, Failures: 0 },
    Concentration: false,
    HeroicInspiration: false,
    BonusHeroicInspiration: false,
    ArmorClass: 10,
    Notes: "",
    Gold: 0,
    SkillProficiencies: [],
    SkillExpertise: [],
    Spells: [],
    SpellSlotsUsed: {},
    Feats: [],
    Items: [],
    Equipment: {}
};

const STRING_FIELDS = {
    Name: { min: 1, max: 100 },
    Species: { min: 0, max: 50 },
    Background: { min: 0, max: 50 },
    Notes: { min: 0, max: 5000 }
} as const;

const INTEGER_FIELDS = {
    ArmorClass: { min: 0, max: 40 }
} as const;

// Une classe de personnage : son nom, sa sous-classe (facultative) et son niveau
const CLASS_NAME_LENGTH = { min: 1, max: 50 };
const SUBCLASS_MAX_LENGTH = 50;
const CLASS_LEVEL_RANGE = { min: 1, max: 20 };
const CLASS_FIELDS = ["Name", "Subclass", "Level"] as const;
// Une seule entrée par classe : il n'y en a pas plus de 12 dans les règles
const MAX_CLASSES = 12;
// Le niveau d'aventurier (somme des niveaux des classes) ne dépasse pas 20
const MAX_ADVENTURER_LEVEL = 20;

const ABILITY_RANGE = { min: 1, max: 30 };
// Aucune classe n'a plus de 4 emplacements d'un même niveau
const MAX_GOLD = 999_999_999.99;
const SPELL_SLOTS_USED_RANGE = { min: 0, max: 4 };
const HIT_POINT_RANGE = { min: 0, max: 9999 };
const DEATH_SAVE_RANGE = { min: 0, max: 3 };
const ID_LIST_FIELDS = ["Spells", "Feats"] as const;
const MAX_IDS = 500;
const MAX_ID_LENGTH = 100;
const ITEM_QUANTITY_RANGE = { min: 1, max: 999 };

const isId = (id: unknown): id is string => typeof id === "string" && id.length > 0 && id.length <= MAX_ID_LENGTH;

const isPlainObject = (value: unknown): value is Record<string, unknown> =>
    typeof value === "object" && value !== null && !Array.isArray(value);

const checkInteger = (label: string, value: unknown, range: { min: number; max: number }, errors: string[]): value is number => {
    if (!Number.isInteger(value) || (value as number) < range.min || (value as number) > range.max) {
        errors.push(`"${label}" doit être un entier entre ${range.min} et ${range.max}`);
        return false;
    }
    return true;
};

// Valide les champs d'un objet de nombres (Abilities, HitPoints) : seuls les noms autorisés sont acceptés
const validateNumberGroup = <K extends string>(
    label: string,
    value: unknown,
    allowedKeys: readonly K[],
    range: { min: number; max: number },
    errors: string[]
): Partial<Record<K, number>> | undefined => {
    if (!isPlainObject(value)) {
        errors.push(`"${label}" doit être un objet`);
        return undefined;
    }

    const result: Partial<Record<K, number>> = {};
    for (const [key, fieldValue] of Object.entries(value)) {
        if (!(allowedKeys as readonly string[]).includes(key)) {
            errors.push(`Champ inconnu : "${label}.${key}"`);
        } else if (checkInteger(`${label}.${key}`, fieldValue, range, errors)) {
            result[key as K] = fieldValue;
        }
    }
    return result;
};

// Valide la liste des classes : au moins une, sans doublon, chacune avec un nom et un niveau, 20 niveaux au total
const validateClasses = (value: unknown, errors: string[]): CharacterClass[] | undefined => {
    if (!Array.isArray(value) || value.length < 1 || value.length > MAX_CLASSES) {
        errors.push(`"Classes" doit être une liste de 1 à ${MAX_CLASSES} classes`);
        return undefined;
    }

    const initialErrors = errors.length;
    const classes: CharacterClass[] = [];

    value.forEach((entry, index) => {
        const label = `Classes[${index}]`;
        if (!isPlainObject(entry)) {
            errors.push(`"${label}" doit être un objet`);
            return;
        }

        for (const key of Object.keys(entry)) {
            if (!(CLASS_FIELDS as readonly string[]).includes(key)) {
                errors.push(`Champ inconnu : "${label}.${key}"`);
            }
        }

        const name = typeof entry.Name === "string" ? entry.Name.trim() : undefined;
        const subclass = entry.Subclass === undefined ? "" : typeof entry.Subclass === "string" ? entry.Subclass.trim() : undefined;
        const validName = name !== undefined && name.length >= CLASS_NAME_LENGTH.min && name.length <= CLASS_NAME_LENGTH.max;
        if (!validName) {
            errors.push(`"${label}.Name" doit être une chaîne de ${CLASS_NAME_LENGTH.min} à ${CLASS_NAME_LENGTH.max} caractères`);
        }
        if (subclass === undefined || subclass.length > SUBCLASS_MAX_LENGTH) {
            errors.push(`"${label}.Subclass" doit être une chaîne de ${SUBCLASS_MAX_LENGTH} caractères maximum`);
        }
        if (checkInteger(`${label}.Level`, entry.Level, CLASS_LEVEL_RANGE, errors) && validName && subclass !== undefined && subclass.length <= SUBCLASS_MAX_LENGTH) {
            classes.push({ Name: name, Subclass: subclass, Level: entry.Level });
        }
    });

    if (errors.length > initialErrors) {
        return undefined;
    }

    const names = classes.map(({ Name }) => normalizeForComparison(Name));
    if (new Set(names).size !== names.length) {
        errors.push('"Classes" ne peut pas contenir deux fois la même classe');
        return undefined;
    }
    if (classes.reduce((total, { Level }) => total + Level, 0) > MAX_ADVENTURER_LEVEL) {
        errors.push(`Le niveau d'aventurier (somme des niveaux des classes) ne peut pas dépasser ${MAX_ADVENTURER_LEVEL}`);
        return undefined;
    }
    return classes;
};

// Valide l'inventaire : une seule ligne par objet, avec sa quantité
const validateItems = (value: unknown, errors: string[]): InventoryItem[] | undefined => {
    const valid = Array.isArray(value)
        && value.length <= MAX_IDS
        && value.every((entry) => isPlainObject(entry)
            && Object.keys(entry).every((key) => key === "Id" || key === "Quantity")
            && isId(entry.Id)
            && Number.isInteger(entry.Quantity)
            && (entry.Quantity as number) >= ITEM_QUANTITY_RANGE.min
            && (entry.Quantity as number) <= ITEM_QUANTITY_RANGE.max)
        && new Set(value.map((entry) => entry.Id)).size === value.length;

    if (!valid) {
        errors.push(`"Items" doit être une liste d'au plus ${MAX_IDS} objets distincts { Id, Quantity }, avec une quantité entre ${ITEM_QUANTITY_RANGE.min} et ${ITEM_QUANTITY_RANGE.max}`);
        return undefined;
    }
    return value as InventoryItem[];
};

// Valide l'équipement : seuls les emplacements connus, chacun avec l'identifiant d'un objet
const validateEquipment = (value: unknown, errors: string[]): Equipment | undefined => {
    const valid = isPlainObject(value)
        && Object.entries(value).every(([slot, id]) => (EQUIPMENT_SLOTS as readonly string[]).includes(slot) && isId(id));

    if (!valid) {
        errors.push(`"Equipment" doit être un objet associant un emplacement (${EQUIPMENT_SLOTS.join(", ")}) à l'identifiant d'un objet`);
        return undefined;
    }
    return value as Equipment;
};

// Valide un corps de requête partiel : tout champ présent doit être valide, tout champ inconnu est refusé
export const validatePatch = (body: unknown): ValidationResult<CharacterPatch> => {
    if (!isPlainObject(body)) {
        return { ok: false, errors: ["Le corps de la requête doit être un objet JSON"] };
    }

    const errors: string[] = [];
    const patch: Record<string, unknown> = {};

    for (const [key, value] of Object.entries(body)) {
        if (key in STRING_FIELDS) {
            const { min, max } = STRING_FIELDS[key as keyof typeof STRING_FIELDS];
            const trimmed = typeof value === "string" ? value.trim() : undefined;
            if (trimmed === undefined || trimmed.length < min || trimmed.length > max) {
                errors.push(`"${key}" doit être une chaîne de ${min === 0 ? "" : `${min} à `}${max} caractères${min === 0 ? " maximum" : ""}`);
            } else {
                patch[key] = trimmed;
            }
        } else if (key in INTEGER_FIELDS) {
            if (checkInteger(key, value, INTEGER_FIELDS[key as keyof typeof INTEGER_FIELDS], errors)) {
                patch[key] = value;
            }
        } else if ((BOOLEAN_FIELDS as readonly string[]).includes(key)) {
            if (typeof value === "boolean") {
                patch[key] = value;
            } else {
                errors.push(`"${key}" doit être un booléen`);
            }
        } else if (key === "Classes") {
            const classes = validateClasses(value, errors);
            if (classes) patch[key] = classes;
        } else if (key === "Abilities") {
            const abilities = validateNumberGroup(key, value, ABILITIES, ABILITY_RANGE, errors);
            if (abilities) patch[key] = abilities;
        } else if (key === "HitPoints") {
            const hitPoints = validateNumberGroup(key, value, HIT_POINT_FIELDS, HIT_POINT_RANGE, errors);
            if (hitPoints) patch[key] = hitPoints;
        } else if (key === "DeathSaves") {
            const deathSaves = validateNumberGroup(key, value, DEATH_SAVE_FIELDS, DEATH_SAVE_RANGE, errors);
            if (deathSaves) patch[key] = { ...DEFAULT_CHARACTER.DeathSaves, ...deathSaves };
        } else if (key === "Gold") {
            // Tolérance aux erreurs de flottants (ex: 0.1 + 0.2) avant de vérifier qu'il n'y a pas plus de 2 décimales
            const cents = typeof value === "number" ? value * 100 : NaN;
            if (typeof value === "number" && Number.isFinite(cents) && value >= 0 && value <= MAX_GOLD
                && Math.abs(cents - Math.round(cents)) < 1e-6) {
                patch[key] = Math.round(cents) / 100;
            } else {
                errors.push(`"Gold" doit être un nombre entre 0 et ${MAX_GOLD} avec au plus 2 décimales`);
            }
        } else if (key === "Items") {
            const items = validateItems(value, errors);
            if (items) patch[key] = items;
        } else if (key === "Equipment") {
            const equipment = validateEquipment(value, errors);
            if (equipment) patch[key] = equipment;
        } else if (key === "SpellSlotsUsed") {
            const used = validateNumberGroup(key, value, SPELL_LEVELS, SPELL_SLOTS_USED_RANGE, errors);
            if (used) patch[key] = used;
        } else if (key === "SkillProficiencies" || key === "SkillExpertise") {
            const valid = Array.isArray(value) && value.every((skill) => (SKILL_KEYS as string[]).includes(skill));
            if (valid) {
                patch[key] = [...new Set(value as string[])];
            } else {
                errors.push(`"${key}" doit être une liste de compétences parmi : ${SKILL_KEYS.join(", ")}`);
            }
        } else if ((ID_LIST_FIELDS as readonly string[]).includes(key)) {
            const valid = Array.isArray(value)
                && value.length <= MAX_IDS
                && value.every(isId);
            if (valid) {
                patch[key] = [...new Set(value as string[])];
            } else {
                errors.push(`"${key}" doit être une liste d'au plus ${MAX_IDS} identifiants (chaînes non vides)`);
            }
        } else {
            errors.push(`Champ inconnu : "${key}"`);
        }
    }

    return errors.length > 0 ? { ok: false, errors } : { ok: true, value: patch as CharacterPatch };
};

// Valide la création d'un personnage : Name et Classes sont obligatoires, le reste prend sa valeur par défaut
export const validateNewCharacter = (body: unknown): ValidationResult<CharacterData> => {
    const result = validatePatch(body);
    if (!result.ok) {
        return result;
    }

    const missing = (["Name", "Classes"] as const).filter((field) => result.value[field] === undefined);
    if (missing.length > 0) {
        return { ok: false, errors: missing.map((field) => `"${field}" est obligatoire`) };
    }

    const { Abilities, HitPoints, ...rest } = result.value;
    const abilities = { ...DEFAULT_CHARACTER.Abilities, ...Abilities };

    // PV max calculés d'après les classes, leurs niveaux et la Constitution, sauf si le client les fournit
    // explicitement (ex: PV obtenus par jets de dés). Les PV actuels démarrent au maximum.
    const maxHitPoints = HitPoints?.Max ?? computeMaxHitPoints(rest.Classes!, abilities.Constitution) ?? 0;

    return {
        ok: true,
        value: {
            ...DEFAULT_CHARACTER,
            ...rest,
            Abilities: abilities,
            HitPoints: { Current: maxHitPoints, Temporary: 0, ...HitPoints, Max: maxHitPoints }
        } as CharacterData
    };
};
