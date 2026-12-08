<template>
  <UModal
    v-model:open="open"
    title="Sorts préparés"
    :description="`${selected.size} sort(s) sélectionné(s)`"
  >
    <template #body>
      <div class="space-y-3">
        <UInput
          v-model="search"
          icon="i-lucide-search"
          placeholder="Rechercher un sort..."
          aria-label="Rechercher un sort"
          class="w-full"
        />
        <div class="grid grid-cols-2 gap-2">
          <USelectMenu
            v-model="levels"
            :items="levelItems"
            value-key="value"
            multiple
            :search-input="false"
            placeholder="Tous les niveaux"
            aria-label="Filtrer par niveau"
            class="w-full"
          />
          <USelectMenu
            v-model="classes"
            :items="classItems"
            multiple
            :search-input="false"
            placeholder="Toutes les classes"
            aria-label="Filtrer par classe"
            class="w-full"
          />
        </div>

        <div
          v-if="loading"
          class="flex items-center justify-center gap-3 py-10 text-muted"
        >
          <UIcon
            name="i-lucide-loader-circle"
            class="size-5 animate-spin"
          />
          Chargement...
        </div>
        <p
          v-else-if="!groups.length"
          class="py-10 text-center text-muted"
        >
          Aucun sort ne correspond à ces filtres.
        </p>
        <div
          v-else
          class="h-[50dvh] overflow-y-auto"
        >
          <section
            v-for="group in groups"
            :key="group.level"
          >
            <h3 class="sticky top-0 z-10 bg-default py-1 text-sm font-semibold uppercase tracking-wider text-muted">
              {{ spellLevelLabel(group.level) }}
            </h3>
            <ul class="divide-y divide-default">
              <li
                v-for="spell in group.spells"
                :key="spell.id"
              >
                <UCheckbox
                  :model-value="selected.has(spell.id)"
                  :label="spell.Name"
                  :description="spell.School"
                  :ui="{ root: 'items-center', wrapper: 'flex-1', label: 'block cursor-pointer', description: 'cursor-pointer' }"
                  class="py-2"
                  @update:model-value="toggle(spell.id, $event === true)"
                />
              </li>
            </ul>
          </section>
        </div>

        <p
          v-if="saveError"
          class="text-sm text-error"
        >
          {{ saveError }}
        </p>
      </div>
    </template>
    <template #footer>
      <div class="flex w-full justify-end gap-2">
        <UButton
          color="neutral"
          variant="outline"
          @click="open = false"
        >
          Annuler
        </UButton>
        <UButton
          icon="i-lucide-check"
          :loading="saving"
          @click="emit('save', [...selected])"
        >
          Enregistrer
        </UButton>
      </div>
    </template>
  </UModal>
</template>

<script setup lang="ts">
const props = defineProps<{
  spells: SpellSummary[]
  // Sorts déjà préparés (ids)
  prepared: string[]
  characterClasses: CharacterClass[]
  loading?: boolean
  saving?: boolean
  saveError?: string
}>()
const emit = defineEmits<{ save: [ids: string[]] }>()
const open = defineModel<boolean>('open', { required: true })

const search = ref('')
const levels = ref<number[]>([])
const classes = ref<string[]>([])
const selected = ref(new Set<string>())

// Comparaison sans casse ni accents (ex: « rodeur » = « Rôdeur »)
const normalize = (text: string) => text.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase().trim()

const levelItems = computed(() =>
  [...new Set(props.spells.map(spell => spell.Level))]
    .sort((a, b) => a - b)
    .map(level => ({ label: spellLevelLabel(level), value: level }))
)
const classItems = computed(() =>
  [...new Set(props.spells.flatMap(spell => spell.Classes))].sort((a, b) => a.localeCompare(b, 'fr'))
)

// Classes du personnage présentes dans la liste des sorts. Le Chevalier occulte et l'Escroc arcanique
// piochent dans les sorts de Magicien. Sans classe incantatrice : aucun filtre.
function defaultClasses() {
  const wanted = new Set(props.characterClasses.flatMap(({ Name, Subclass }) =>
    ['chevalier occulte', 'escroc arcanique'].includes(normalize(Subclass ?? ''))
      ? [normalize(Name), 'magicien']
      : [normalize(Name)]
  ))
  return classItems.value.filter(name => wanted.has(normalize(name)))
}

// À chaque ouverture : on repart des sorts enregistrés et des filtres par défaut
watch(open, (isOpen) => {
  if (!isOpen) return
  selected.value = new Set(props.prepared)
  search.value = ''
  levels.value = []
  classes.value = defaultClasses()
}, { immediate: true })

// Si la liste des sorts arrive après l'ouverture, applique alors le filtre par défaut
watch(() => props.spells.length, (length, previous) => {
  if (open.value && !previous && length) classes.value = defaultClasses()
})

const groups = computed(() => {
  const query = normalize(search.value)
  const result: { level: number, spells: SpellSummary[] }[] = []
  for (const spell of props.spells) {
    if (levels.value.length && !levels.value.includes(spell.Level)) continue
    if (classes.value.length && !spell.Classes.some(name => classes.value.includes(name))) continue
    if (query && !normalize(spell.Name).includes(query)) continue
    const group = result.find(g => g.level === spell.Level)
    if (group) group.spells.push(spell)
    else result.push({ level: spell.Level, spells: [spell] })
  }
  return result
})

// La sélection est conservée même quand les filtres masquent un sort
function toggle(id: string, on: boolean) {
  if (on) selected.value.add(id)
  else selected.value.delete(id)
}
</script>
