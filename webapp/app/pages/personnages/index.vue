<template>
  <div class="mx-auto max-w-3xl p-4 pt-[calc(var(--safe-top)+1rem)] pb-[calc(var(--bottom-nav-height)+1rem)] md:p-8 lg:pt-8 lg:pb-8">
    <div class="mb-6 flex items-center justify-between gap-4">
      <h1 class="text-2xl font-bold">
        Personnages
      </h1>
      <UButton
        icon="i-lucide-plus"
        :disabled="limitReached"
        @click="openCreate"
      >
        Nouveau
      </UButton>
    </div>

    <UAlert
      v-if="limitReached"
      color="warning"
      variant="subtle"
      class="mb-3"
      :description="`Limite de ${maxCharacters} personnages atteinte : supprimez un personnage pour en créer ou en dupliquer un autre.`"
    />

    <UAlert
      v-if="error"
      color="error"
      variant="subtle"
      title="Impossible de charger les personnages"
      :description="error.message"
    />
    <div
      v-else-if="status === 'pending' && !data"
      class="flex items-center justify-center gap-3 rounded-lg border border-default py-16 text-muted"
    >
      <UIcon
        name="i-lucide-loader-circle"
        class="size-5 animate-spin"
      />
      Chargement...
    </div>
    <div
      v-else-if="!data?.characters.length"
      class="rounded-lg border border-dashed border-default py-16 text-center text-muted"
    >
      Aucun personnage pour l'instant.
    </div>
    <UAlert
      v-if="duplicateError"
      color="error"
      variant="subtle"
      class="mb-3"
      :description="duplicateError"
    />
    <p
      v-if="!error && data"
      class="mb-2 text-right text-sm tabular-nums"
      :class="limitReached ? 'font-semibold text-warning' : 'text-muted'"
      title="Nombre de personnages / limite par compte"
    >
      {{ data.count }}/{{ maxCharacters }}
    </p>
    <ul
      v-if="!error && data?.characters.length"
      class="space-y-3"
    >
      <li
        v-for="character in data.characters"
        :key="character.id"
        class="flex items-center gap-2"
      >
        <NuxtLink
          :to="`/personnages/${character.id}`"
          class="flex min-w-0 flex-1 items-center justify-between gap-4 rounded-lg border border-default p-4 transition-colors hover:bg-elevated"
        >
          <div class="min-w-0">
            <p class="truncate font-semibold">
              {{ character.Name }}
            </p>
            <p class="truncate text-sm text-muted">
              {{ [character.Species, classesLabel(character.Classes)].filter(Boolean).join(' · ') }} · Niveau d'aventurier {{ character.Level }}
            </p>
          </div>
          <div class="flex shrink-0 items-center gap-1 text-sm">
            <UIcon
              name="i-lucide-heart"
              class="size-4 text-error"
            />
            {{ character.HitPoints?.Current ?? 0 }}/{{ character.HitPoints?.Max ?? 0 }}
          </div>
        </NuxtLink>
        <UButton
          icon="i-lucide-copy"
          color="neutral"
          variant="ghost"
          :aria-label="`Dupliquer ${character.Name}`"
          title="Dupliquer"
          :loading="duplicatingId === character.id"
          :disabled="!!duplicatingId || limitReached"
          @click="duplicate(character.id)"
        />
      </li>
    </ul>

    <UModal
      v-model:open="creating"
      title="Nouveau personnage"
    >
      <template #body>
        <form
          id="create-character"
          class="space-y-4"
          @submit.prevent="submit"
        >
          <UFormField
            label="Nom"
            required
          >
            <UInput
              v-model="form.Name"
              class="w-full"
              maxlength="100"
              autofocus
            />
          </UFormField>
          <ClassesEditor v-model="form.Classes" />
          <UFormField label="Espèce">
            <USelect
              v-model="form.Species"
              :items="[...characterSpecies]"
              placeholder="Choisir une espèce"
              class="w-full"
            />
          </UFormField>
          <UFormField label="Caractéristiques">
            <div class="grid grid-cols-2 gap-3 sm:grid-cols-3">
              <UFormField
                v-for="ability in abilities"
                :key="ability.key"
                :label="ability.label"
                size="sm"
              >
                <UInputNumber
                  v-model="form.Abilities[ability.key]"
                  :min="1"
                  :max="30"
                />
              </UFormField>
            </div>
          </UFormField>
          <UAlert
            v-if="createError"
            color="error"
            variant="subtle"
            :description="createError"
          />
        </form>
      </template>
      <template #footer>
        <UButton
          color="neutral"
          variant="outline"
          @click="creating = false"
        >
          Annuler
        </UButton>
        <UButton
          type="submit"
          form="create-character"
          :loading="saving"
          :disabled="!form.Name.trim() || !form.Classes.length || form.Classes.some(c => !c.Name.trim())"
        >
          Créer
        </UButton>
      </template>
    </UModal>
  </div>
</template>

<script setup lang="ts">
const api = useCharactersApi()
const { data, status, error, refresh } = useLazyFetch<{ count: number, characters: CharacterSummary[] }>(api.base, {
  ...api.options,
  key: 'characters'
})

const limitReached = computed(() => (data.value?.count ?? 0) >= maxCharacters)

// L'API détaille les erreurs de validation (details) ou donne un message unique (error, ex: limite atteinte)
const apiMessage = (e: unknown, fallback: string) => {
  const body = (e as { data?: { details?: string[], error?: string } }).data
  return body?.details?.join(' ') ?? body?.error ?? fallback
}

const creating = ref(false)
const saving = ref(false)
const createError = ref('')
const emptyForm = () => ({
  Name: '',
  Classes: [{ Name: '', Subclass: '', Level: 1 }] as CharacterClass[],
  Species: '',
  Abilities: Object.fromEntries(abilities.map(a => [a.key, 10])) as Record<typeof abilities[number]['key'], number>
})
const form = reactive(emptyForm())

function openCreate() {
  Object.assign(form, emptyForm())
  createError.value = ''
  creating.value = true
}

async function submit() {
  saving.value = true
  createError.value = ''
  try {
    const character = await api.create({ ...form, Classes: form.Classes.map(({ Name, Subclass, Level }) => ({ Name: Name.trim(), Subclass: Subclass.trim(), Level })) })
    await navigateTo(`/personnages/${character.id}`)
  } catch (e) {
    createError.value = apiMessage(e, 'Création impossible, réessayez.')
  } finally {
    saving.value = false
  }
}

const duplicatingId = ref('')
const duplicateError = ref('')

async function duplicate(id: string) {
  duplicatingId.value = id
  duplicateError.value = ''
  try {
    await api.duplicate(id)
    await refresh()
  } catch (e) {
    duplicateError.value = apiMessage(e, 'Duplication impossible, réessayez.')
  } finally {
    duplicatingId.value = ''
  }
}

useHead({ title: 'Personnages' })
</script>
