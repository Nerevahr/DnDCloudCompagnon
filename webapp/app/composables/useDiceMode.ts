// Mode de jet de dés : « manual » (le joueur lance ses dés et saisit le résultat) ou « app » (l'application tire
// le d20). Choix gardé en localStorage, propre à l'appareil comme le thème.
export type DiceMode = 'manual' | 'app'

const STORAGE_KEY = 'dnd-dice-mode'

function readMode(): DiceMode {
  try {
    return localStorage.getItem(STORAGE_KEY) === 'app' ? 'app' : 'manual'
  } catch {
    return 'manual'
  }
}

export function useDiceMode() {
  const diceMode = useState<DiceMode>('dice-mode', () => (import.meta.client ? readMode() : 'manual'))

  function setDiceMode(mode: DiceMode) {
    diceMode.value = mode
    try {
      localStorage.setItem(STORAGE_KEY, mode)
    } catch { /* stockage indisponible : le choix ne survivra pas au rechargement */ }
  }

  return { diceMode, setDiceMode }
}

// d20 tiré avec le générateur cryptographique du navigateur, sans biais de modulo
export function rollD20(): number {
  const limit = Math.floor(2 ** 32 / 20) * 20
  const buffer = new Uint32Array(1)
  do {
    crypto.getRandomValues(buffer)
  } while (buffer[0]! >= limit)
  return (buffer[0]! % 20) + 1
}

export type RollMode = 'normal' | 'advantage' | 'disadvantage'

// État d'un jet de d20 dans une modale : un dé, ou deux dés dont on garde le meilleur (avantage) ou le pire
// (désavantage), ce dernier uniquement en mode « app » ; en mode « manual », le joueur saisit son dé.
export function useD20Roll() {
  const { diceMode } = useDiceMode()
  const mode = ref<RollMode>('normal')
  const first = ref<number>()
  const second = ref<number>()
  // Incrémentés à chaque relance : un d20 culbute même si la valeur tirée est identique à la précédente
  const firstRolls = ref(0)
  const secondRolls = ref(0)

  // Dé écarté ou conservé : 0 = premier, 1 = second
  const kept = computed<0 | 1>(() => {
    const a = first.value
    const b = second.value
    if (mode.value === 'normal' || a == null || b == null) return 0
    if (mode.value === 'advantage') return b > a ? 1 : 0
    return b < a ? 1 : 0
  })

  // Résultat retenu ; indéfini tant qu'un dé attendu n'est pas connu
  const value = computed(() => {
    if (mode.value === 'normal') return first.value
    if (first.value == null || second.value == null) return undefined
    return kept.value === 0 ? first.value : second.value
  })

  function rollSecond() {
    second.value = rollD20()
    secondRolls.value++
  }

  // Nouveau jet à l'ouverture de la modale : retour à un seul dé
  function start() {
    mode.value = 'normal'
    second.value = undefined
    // Mode application : le d20 est tiré tout de suite, sans rien demander au joueur
    first.value = diceMode.value === 'app' ? rollD20() : undefined
  }

  function reroll() {
    first.value = rollD20()
    firstRolls.value++
    if (mode.value !== 'normal') rollSecond()
  }

  // Recliquer sur le mode actif revient à un seul dé. Passer d'avantage à désavantage garde les mêmes dés.
  function toggleMode(next: Exclude<RollMode, 'normal'>) {
    mode.value = mode.value === next ? 'normal' : next
    if (mode.value === 'normal') second.value = undefined
    else if (second.value == null && diceMode.value === 'app') rollSecond()
  }

  return reactive({
    mode,
    first,
    second,
    firstRolls,
    secondRolls,
    kept,
    value,
    start,
    reroll,
    toggleMode,
    setFirst: (v: number | null | undefined) => { first.value = v ?? undefined }
  })
}
