<template>
  <!-- d20 en 3D : icosaèdre de 20 faces triangulaires (CSS 3D), qui roule puis se pose sur la face du résultat -->
  <div
    ref="root"
    class="d20"
    :class="{ 'd20--crit': value === 20, 'd20--fumble': value === 1 }"
    role="img"
    :aria-label="`d20 : ${value}`"
  >
    <div
      class="d20__stage"
      :style="{ transform: `scale(${scale})` }"
    >
      <div
        ref="solid"
        class="d20__solid"
        :style="{ transform: initial.solid }"
      >
        <svg
          v-for="(face, i) in FACES"
          :key="i"
          ref="faceEls"
          class="d20__face"
          :viewBox="`0 0 ${EDGE} ${HEIGHT}`"
          :width="EDGE"
          :height="HEIGHT"
          :style="{ transform: face.transform, '--lit': initial.lit[i] }"
        >
          <polygon :points="`${EDGE / 2},0 ${EDGE},${HEIGHT} 0,${HEIGHT}`" />
          <text
            :x="EDGE / 2"
            :y="HEIGHT * 2 / 3"
            text-anchor="middle"
            dominant-baseline="central"
            font-weight="700"
            :font-size="face.number >= 10 ? 22 : 26"
            :text-decoration="face.number === 6 || face.number === 9 ? 'underline' : 'none'"
          >{{ face.number }}</text>
        </svg>
      </div>
    </div>
  </div>
</template>

<script lang="ts">
type Vec = [number, number, number]
// Matrice 3×3 en lignes : M · v. Repère CSS (x à droite, y vers le bas, z vers l'observateur)
type Mat = [Vec, Vec, Vec]

const EDGE = 70 // arête du dé, en px de conception
const HEIGHT = EDGE * Math.sqrt(3) / 2 // hauteur d'une face triangulaire
const STAGE = 150 // côté de la scène : le dé tient dedans même en plein roulé
const PERSPECTIVE = 520
const DURATION = 1500 // ms
const LIGHT = normalize([-0.45, -0.7, 0.6])

const dot = (a: Vec, b: Vec) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
const cross = (a: Vec, b: Vec): Vec => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0]
]
function normalize(v: Vec): Vec {
  const n = Math.hypot(...v)
  return [v[0] / n, v[1] / n, v[2] / n]
}
const mul = (a: Mat, b: Mat): Mat =>
  a.map(row => [0, 1, 2].map(c => row[0] * b[0]![c]! + row[1] * b[1]![c]! + row[2] * b[2]![c]!)) as Mat
const apply = (m: Mat, v: Vec): Vec => [dot(m[0], v), dot(m[1], v), dot(m[2], v)]

// Rotation d'un angle autour d'un axe unitaire (formule de Rodrigues)
function axisAngle([x, y, z]: Vec, a: number): Mat {
  const c = Math.cos(a)
  const s = Math.sin(a)
  const t = 1 - c
  return [
    [t * x * x + c, t * x * y - s * z, t * x * z + s * y],
    [t * x * y + s * z, t * y * y + c, t * y * z - s * x],
    [t * x * z - s * y, t * y * z + s * x, t * z * z + c]
  ]
}

// matrix3d() attend les colonnes les unes après les autres
const toCss = (m: Mat, tx = 0, ty = 0, tz = 0) =>
  `matrix3d(${m[0][0]},${m[1][0]},${m[2][0]},0,${m[0][1]},${m[1][1]},${m[2][1]},0,${m[0][2]},${m[1][2]},${m[2][2]},0,${tx},${ty},${tz},1)`

// Icosaèdre : 12 sommets (0, ±1, ±φ) et permutations, 20 faces
const PHI = (1 + Math.sqrt(5)) / 2
const VERTICES: Vec[] = ([
  [-1, PHI, 0], [1, PHI, 0], [-1, -PHI, 0], [1, -PHI, 0],
  [0, -1, PHI], [0, 1, PHI], [0, -1, -PHI], [0, 1, -PHI],
  [PHI, 0, -1], [PHI, 0, 1], [-PHI, 0, -1], [-PHI, 0, 1]
] as Vec[]).map((v) => {
  const k = EDGE / 2 // arête de l'icosaèdre non normalisé = 2
  return [v[0] * k, v[1] * k, v[2] * k] as Vec
})
const TRIANGLES = [
  [0, 11, 5], [0, 5, 1], [0, 1, 7], [0, 7, 10], [0, 10, 11],
  [1, 5, 9], [5, 11, 4], [11, 10, 2], [10, 7, 6], [7, 1, 8],
  [3, 9, 4], [3, 4, 2], [3, 2, 6], [3, 6, 8], [3, 8, 9],
  [4, 9, 5], [2, 4, 11], [6, 2, 10], [8, 6, 7], [9, 8, 1]
]

interface Face {
  normal: Vec
  number: number
  /** Position de la face sur le solide */
  transform: string
  /** Rotation qui amène cette face face à l'observateur, numéro à l'endroit */
  facing: Mat
}

const centroids = TRIANGLES.map((t) => {
  const [a, b, c] = t.map(i => VERTICES[i]!) as [Vec, Vec, Vec]
  return [(a[0] + b[0] + c[0]) / 3, (a[1] + b[1] + c[1]) / 3, (a[2] + b[2] + c[2]) / 3] as Vec
})

// Numérotation : deux faces opposées font toujours 21
const numbers: number[] = []
let next = 1
centroids.forEach((c, i) => {
  if (numbers[i]) return
  const opposite = centroids.findIndex(o => dot(normalize(c), normalize(o)) < -0.99)
  numbers[i] = next
  numbers[opposite] = 21 - next
  next++
})

const FACES: Face[] = TRIANGLES.map((t, i) => {
  const c = centroids[i]!
  const normal = normalize(c)
  const apex = VERTICES[t[0]!]!
  const up = normalize([apex[0] - c[0], apex[1] - c[1], apex[2] - c[2]])
  // Repère local de la face : y vers le bas (opposé à la pointe), z vers l'extérieur, x = y × z
  const y: Vec = [-up[0], -up[1], -up[2]]
  const x = cross(y, normal)
  const m: Mat = [
    [x[0], y[0], normal[0]],
    [x[1], y[1], normal[1]],
    [x[2], y[2], normal[2]]
  ]
  return {
    normal,
    number: numbers[i]!,
    // Le centre de gravité du triangle (à 2/3 de la hauteur) sert d'origine : il va sur le centre de la face
    transform: toCss(m, c[0], c[1], c[2]),
    facing: [x, y, normal] // transposée de m : repère de la face -> repère de l'écran
  }
})

// Au repos, la face du résultat est parfaitement de face, numéro à l'endroit
function restMatrix(value: number): Mat {
  return FACES.find(f => f.number === value)!.facing
}

// Éclairage : plus la face regarde la lumière, plus elle est claire
function lighting(m: Mat): number[] {
  return FACES.map(f => 0.3 + 0.7 * Math.max(0, dot(apply(m, f.normal), LIGHT)))
}
</script>

<script setup lang="ts">
const props = defineProps<{ value: number, rollId?: number }>()

const root = ref<HTMLElement>()
const solid = ref<HTMLElement>()
const faceEls = ref<SVGElement[]>([])
const scale = ref(1)

// Valeurs du premier rendu ; ensuite on pilote le DOM directement à chaque image
const initialMatrix = restMatrix(props.value)
const initial = {
  solid: toCss(initialMatrix),
  lit: lighting(initialMatrix)
}

let frame = 0
let observer: ResizeObserver | undefined

function paint(m: Mat, lift: number) {
  if (!solid.value) return
  solid.value.style.transform = `translateY(${lift}px) ${toCss(m)}`
  lighting(m).forEach((lit, i) => faceEls.value[i]?.style.setProperty('--lit', String(lit)))
}

function roll(value: number) {
  cancelAnimationFrame(frame)
  const rest = restMatrix(value)
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
    paint(rest, 0)
    return
  }
  // Culbute autour d'un axe aléatoire, qui ralentit jusqu'à la face du résultat, avec des rebonds qui s'amortissent
  const axis = normalize([Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5])
  const turns = (2 + Math.random() * 1.5) * 2 * Math.PI
  const start = performance.now()
  const step = (now: number) => {
    const t = Math.min((now - start) / DURATION, 1)
    const slowing = (1 - t) ** 3
    const lift = -46 * (1 - t) ** 1.5 * Math.abs(Math.sin(3 * Math.PI * t))
    paint(mul(axisAngle(axis, turns * slowing), rest), lift)
    if (t < 1) frame = requestAnimationFrame(step)
  }
  frame = requestAnimationFrame(step)
}

onMounted(() => {
  // La scène est dessinée en px de conception : on l'adapte à la taille donnée au composant (size-24, etc.)
  observer = new ResizeObserver(() => {
    if (root.value) scale.value = root.value.clientWidth / STAGE
  })
  observer.observe(root.value!)
  roll(props.value)
})
watch(() => [props.value, props.rollId], () => roll(props.value))
onBeforeUnmount(() => {
  cancelAnimationFrame(frame)
  observer?.disconnect()
})
</script>

<style scoped>
/* Couleurs via les variables de Nuxt UI */
.d20 {
  --d20-base: var(--ui-primary);
  --d20-text: white;
  --d20-text-outline: rgb(0 0 0 / 0.25);
  position: relative;
  aspect-ratio: 1;
}
/* 20 naturel : succès critique, dé doré (chiffres foncés pour rester lisibles sur l'or) ; 1 naturel : échec critique */
.d20--crit {
  --d20-base: #f0b400;
  --d20-text: #3b2600;
  --d20-text-outline: rgb(255 255 255 / 0.35);
}
.d20--fumble {
  --d20-base: var(--ui-error);
}

.d20__stage {
  position: absolute;
  top: 50%;
  left: 50%;
  width: 150px;
  height: 150px;
  margin: -75px 0 0 -75px;
  transform-origin: center;
  perspective: 520px;
}
.d20__solid {
  position: absolute;
  inset: 0;
  transform-style: preserve-3d;
}
.d20__face {
  position: absolute;
  /* Le centre de gravité du triangle (2/3 de la hauteur) est posé sur le centre de la scène */
  top: calc(50% - 70px * 0.866 * 2 / 3);
  left: calc(50% - 35px);
  transform-origin: 50% 66.667%;
  backface-visibility: hidden;
  overflow: visible;
}
.d20__face polygon {
  /* --lit : éclairement de la face (0 à 1), mis à jour à chaque image */
  fill: color-mix(
    in oklab,
    color-mix(in oklab, var(--d20-base) 72%, white) calc(var(--lit) * 100%),
    color-mix(in oklab, var(--d20-base) 55%, black)
  );
  stroke: rgb(0 0 0 / 0.35);
  stroke-width: 1.5;
  stroke-linejoin: round;
}
.d20__face text {
  fill: var(--d20-text);
  paint-order: stroke;
  stroke: var(--d20-text-outline);
  stroke-width: 2;
}
</style>
