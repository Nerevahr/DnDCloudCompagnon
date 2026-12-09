// Espèces jouables (D&D 2024)
export const characterSpecies = [
  'Aasimar', 'Drakéide', 'Elfe', 'Gnome', 'Goliath',
  'Halfelin', 'Humain', 'Nain', 'Orc', 'Tieffelin'
] as const

// Classes jouables (D&D 2024), avec les noms reconnus par l'API pour le calcul des PV, jets de sauvegarde et sorts
export const characterClasses = [
  'Barbare', 'Barde', 'Clerc', 'Druide', 'Ensorceleur', 'Guerrier',
  'Magicien', 'Moine', 'Occultiste', 'Paladin', 'Rôdeur', 'Roublard'
] as const

// Niveau d'aventurier maximal (somme des niveaux de toutes les classes)
export const maxAdventurerLevel = 20

// Nombre maximal de personnages par utilisateur (même plafond que l'API)
export const maxCharacters = 10

// Une classe du personnage : elle porte son propre niveau et sa sous-classe
export interface CharacterClass {
  Name: string
  Subclass: string
  Level: number
}

// Niveau d'aventurier : somme des niveaux de toutes les classes
export const adventurerLevel = (classes: readonly CharacterClass[]) => classes.reduce((total, { Level }) => total + (Level || 0), 0)

// Classes avec leur niveau, ex: « Magicien 3 / Guerrier 2 » (la sous-classe suit le nom si demandée)
export const classesLabel = (classes: readonly CharacterClass[] | undefined, withSubclass = false) =>
  (classes ?? [])
    .map(({ Name, Subclass, Level }) => `${Name}${withSubclass && Subclass ? ` (${Subclass})` : ''} ${Level}`)
    .join(' / ')

export const abilities = [
  { key: 'Strength', short: 'FOR', label: 'Force' },
  { key: 'Dexterity', short: 'DEX', label: 'Dextérité' },
  { key: 'Constitution', short: 'CON', label: 'Constitution' },
  { key: 'Intelligence', short: 'INT', label: 'Intelligence' },
  { key: 'Wisdom', short: 'SAG', label: 'Sagesse' },
  { key: 'Charisma', short: 'CHA', label: 'Charisme' }
] as const

// Libellés des compétences, par clé renvoyée par l'API (qui en calcule le bonus et la caractéristique associée)
export const skillLabels: Record<string, string> = {
  Acrobatics: 'Acrobaties',
  AnimalHandling: 'Dressage',
  Arcana: 'Arcanes',
  Athletics: 'Athlétisme',
  Deception: 'Tromperie',
  History: 'Histoire',
  Insight: 'Perspicacité',
  Intimidation: 'Intimidation',
  Investigation: 'Investigation',
  Medicine: 'Médecine',
  Nature: 'Nature',
  Perception: 'Perception',
  Performance: 'Représentation',
  Persuasion: 'Persuasion',
  Religion: 'Religion',
  SleightOfHand: 'Escamotage',
  Stealth: 'Discrétion',
  Survival: 'Survie'
}

// Compétences dans l'ordre alphabétique français, comme sur la feuille de personnage
export const skillKeysSorted = Object.keys(skillLabels).sort((a, b) => skillLabels[a]!.localeCompare(skillLabels[b]!, 'fr'))

export interface SkillStat {
  Key: string
  Ability: typeof abilities[number]['key']
  Bonus: number
  Proficiency: 'none' | 'proficient' | 'expertise'
}

export interface CharacterSummary {
  id: string
  Name: string
  // Classes du personnage, chacune avec son niveau ; la première est la classe de départ
  Classes: CharacterClass[]
  Species?: string
  // Niveau d'aventurier : somme des niveaux des classes (calculé par l'API)
  Level: number
  HitPoints: { Current: number, Max: number, Temporary: number }
}

export interface Character extends CharacterSummary {
  Background: string
  ArmorClass: number
  // États de jeu (absents sur les personnages créés avant l'ajout des champs)
  Concentration?: boolean
  HeroicInspiration?: boolean
  BonusHeroicInspiration?: boolean
  // Jets de sauvegarde contre la mort (absent sur les personnages créés avant l'ajout du champ)
  DeathSaves?: { Successes: number, Failures: number }
  Abilities: Record<typeof abilities[number]['key'], number>
  Notes: string
  // Pièces d'or, avec 2 décimales (absent sur les personnages créés avant l'ajout du champ)
  Gold?: number
  // Calculé par l'API d'après le niveau d'aventurier (non stocké)
  ProficiencyBonus?: number
  // Calculé par l'API ; absent si la classe n'incante pas
  Spellcasting?: {
    Ability: typeof abilities[number]['key']
    Modifier: number
    SaveDC: number
    AttackBonus: number
    // Nombre total d'emplacements par niveau de sort (ex: { 1: 4, 2: 2 }), calculé par l'API
    SpellSlots: Record<string, number>
    // Présent seulement si plusieurs classes incantent : leurs statistiques respectives
    ByClass?: { Class: string, Ability: typeof abilities[number]['key'], Modifier: number, SaveDC: number, AttackBonus: number }[]
  }
  // Emplacements dépensés par niveau de sort (ex: { 1: 2 })
  SpellSlotsUsed?: Record<string, number>
  // Compétences maîtrisées / avec expertise (clés de skillLabels)
  SkillProficiencies?: string[]
  SkillExpertise?: string[]
  // Calculé par l'API d'après la classe de départ : bonus de chaque jet de sauvegarde et maîtrise ou non
  SavingThrows?: Record<typeof abilities[number]['key'], { Bonus: number, Proficient: boolean }>
  // Calculées par l'API : bonus de chaque compétence
  Skills?: SkillStat[]
  // Identifiants (slugs) de sorts du compendium
  Spells: string[]
  // Inventaire : objets du compendium et leur quantité
  Items?: InventoryItem[]
  // Objets de l'inventaire portés par le personnage
  Equipment?: Equipment
}

export interface InventoryItem {
  Id: string
  Quantity: number
}

export const maxItemQuantity = 999

export type EquipmentSlot = 'Armor' | 'MainHand' | 'OffHand'
export type Equipment = Partial<Record<EquipmentSlot, string>>

// Emplacements d'équipement et types d'objets du compendium que chacun accepte
export const equipmentSlots: { key: EquipmentSlot, label: string, icon: string, types: string[] }[] = [
  { key: 'Armor', label: 'Armure', icon: 'i-lucide-shirt', types: ['Armure'] },
  { key: 'MainHand', label: 'Main dominante', icon: 'i-lucide-sword', types: ['Arme'] },
  { key: 'OffHand', label: 'Autre main', icon: 'i-lucide-shield', types: ['Arme', 'Bouclier'] }
]

export interface ItemSummary {
  id: string
  Name: string
  Type: string
  // Propres aux armes
  WeaponType?: string
  DamageDice?: string
  DamageType?: string
  WeaponProperties?: string[]
}

// Liste des objets du compendium, triée par nom
export function useItemList() {
  const apiOptions = useApiFetchOptions()
  return useLazyFetch<{ items: ItemSummary[] }>(
    `${useRuntimeConfig().public.apiBase}/api/v1/items`,
    { ...apiOptions, query: { sort: 'name' }, key: 'inventory-items' }
  )
}

export interface SpellSummary {
  id: string
  Name: string
  Level: number
  School: string
  Classes: string[]
  Tags?: string[]
}

export const spellLevelLabel = (level: number) => (level === 0 ? 'Tours de magie' : `Niveau ${level}`)

// Liste des sorts du compendium (même clé et même requête que la page du compendium : cache partagé)
export function useSpellList() {
  const apiOptions = useApiFetchOptions()
  return useLazyFetch<{ spells: SpellSummary[] }>(
    `${useRuntimeConfig().public.apiBase}/api/v1/spells`,
    { ...apiOptions, query: { sort: 'level' }, key: 'compendium-spells' }
  )
}

// Montant d'or avec toujours 2 décimales et séparateur de milliers (ex: 1234.5 → « 1 234,50 »)
const goldFormat = new Intl.NumberFormat('fr-FR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
export const formatGold = (amount: number) => goldFormat.format(amount)

// Nombre avec son signe (ex: 3 → +3, -1 → -1)
export const signed = (value: number) => (value >= 0 ? `+${value}` : String(value))

// Modificateur numérique d'un score de caractéristique (ex: 16 → 3)
export const abilityModifierValue = (score: number) => Math.floor((score - 10) / 2)

// Modificateur de caractéristique avec son signe (ex: 16 → +3)
export const abilityModifier = (score: number) => signed(abilityModifierValue(score))

// Appels d'écriture sur l'API des personnages (la lecture passe par useLazyFetch dans les pages)
export function useCharactersApi() {
  const base = `${useRuntimeConfig().public.apiBase}/api/v1/characters`
  const options = useApiFetchOptions()

  const create = (body: Record<string, unknown>) => $fetch<Character>(base, { ...options, method: 'POST', body })

  return {
    base,
    options,
    create,
    // Copie tout le personnage sauf son identifiant. Les valeurs calculées et les dates sont aussi retirées :
    // l'API les recalcule, et refuse les champs inconnus à la création.
    duplicate: async (id: string) => {
      const {
        id: _id, _self, Level, ProficiencyBonus, SavingThrows, Spellcasting, Skills, CreatedAt, UpdatedAt,
        ...data
      } = await $fetch<Character & Record<string, unknown>>(`${base}/${id}`, options)
      return create(data)
    },
    update: (id: string, body: Record<string, unknown>) => $fetch<Character>(`${base}/${id}`, { ...options, method: 'PATCH', body }),
    remove: (id: string) => $fetch(`${base}/${id}`, { ...options, method: 'DELETE' })
  }
}
