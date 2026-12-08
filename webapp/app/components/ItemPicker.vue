<template>
  <UModal
    v-model:open="open"
    title="Ajouter des objets"
    :description="`${total} objet(s) à ajouter`"
  >
    <template #body>
      <div class="space-y-3">
        <UInput
          v-model="search"
          icon="i-lucide-search"
          placeholder="Rechercher un objet..."
          aria-label="Rechercher un objet"
          class="w-full"
        />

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
          v-else-if="loadError"
          class="py-10 text-center text-error"
        >
          Impossible de charger les objets.
        </p>
        <p
          v-else-if="!filtered.length"
          class="py-10 text-center text-muted"
        >
          Aucun objet ne correspond à cette recherche.
        </p>
        <ul
          v-else
          class="h-[50dvh] divide-y divide-default overflow-y-auto"
        >
          <li
            v-for="item in filtered"
            :key="item.id"
            class="flex items-center justify-between gap-3 py-2"
          >
            <div class="min-w-0">
              <p class="truncate">
                {{ item.Name }}
              </p>
              <p class="text-sm text-muted">
                {{ item.Type }}<template v-if="ownedQuantity(item.id)">
                  · possédé : {{ ownedQuantity(item.id) }}
                </template>
              </p>
            </div>
            <div class="flex shrink-0 items-center gap-2">
              <UButton
                icon="i-lucide-minus"
                color="neutral"
                variant="outline"
                :disabled="saving || !quantity(item.id)"
                :aria-label="`Retirer un ${item.Name}`"
                @click="change(item.id, -1)"
              />
              <span
                class="w-8 text-center font-semibold tabular-nums"
                aria-live="polite"
              >{{ quantity(item.id) }}</span>
              <UButton
                icon="i-lucide-plus"
                color="neutral"
                variant="outline"
                :disabled="saving || ownedQuantity(item.id) + quantity(item.id) >= maxItemQuantity"
                :aria-label="`Ajouter un ${item.Name}`"
                @click="change(item.id, 1)"
              />
            </div>
          </li>
        </ul>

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
          icon="i-lucide-backpack"
          :loading="saving"
          :disabled="!total"
          @click="confirm"
        >
          Ajouter à l'inventaire
        </UButton>
      </div>
    </template>
  </UModal>
</template>

<script setup lang="ts">
const props = defineProps<{
  items: ItemSummary[]
  // Inventaire actuel du personnage
  owned: InventoryItem[]
  loading?: boolean
  loadError?: boolean
  saving?: boolean
  saveError?: string
}>()
const emit = defineEmits<{ add: [items: InventoryItem[]] }>()
const open = defineModel<boolean>('open', { required: true })

const search = ref('')
// Quantités choisies, par identifiant d'objet
const selected = ref(new Map<string, number>())

// Comparaison sans casse ni accents
const normalize = (text: string) => text.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase().trim()

// La sélection est conservée même quand la recherche masque un objet
const filtered = computed(() => {
  const query = normalize(search.value)
  return props.items.filter(item => normalize(item.Name).includes(query))
})

const total = computed(() => [...selected.value.values()].reduce((sum, value) => sum + value, 0))
const quantity = (id: string) => selected.value.get(id) ?? 0
const ownedQuantity = (id: string) => props.owned.find(item => item.Id === id)?.Quantity ?? 0

function change(id: string, delta: number) {
  const next = quantity(id) + delta
  if (next > 0) selected.value.set(id, next)
  else selected.value.delete(id)
}

function confirm() {
  emit('add', [...selected.value].map(([Id, Quantity]) => ({ Id, Quantity })))
}

// Chaque ouverture repart de zéro
watch(open, (isOpen) => {
  if (!isOpen) return
  search.value = ''
  selected.value = new Map()
})
</script>
