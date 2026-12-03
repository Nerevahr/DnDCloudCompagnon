<template>
  <div class="space-y-3">
    <div
      v-for="(entry, index) in model"
      :key="index"
      class="grid grid-cols-[1fr_auto] items-end gap-3 sm:grid-cols-[1fr_1fr_auto_auto]"
    >
      <UFormField
        :label="index === 0 ? 'Classe' : undefined"
        :required="index === 0"
        class="col-span-2 sm:col-span-1"
      >
        <USelect
          v-model="entry.Name"
          :items="itemsFor(entry.Name)"
          placeholder="Choisir une classe"
          class="w-full"
        />
      </UFormField>
      <UFormField
        :label="index === 0 ? 'Sous-classe' : undefined"
        class="col-span-2 sm:col-span-1"
      >
        <UInput
          v-model="entry.Subclass"
          class="w-full"
          maxlength="50"
        />
      </UFormField>
      <UFormField :label="index === 0 ? 'Niveau' : undefined">
        <UInputNumber
          v-model="entry.Level"
          :min="1"
          :max="maxLevelFor(index)"
        />
      </UFormField>
      <UButton
        color="neutral"
        variant="ghost"
        icon="i-lucide-trash-2"
        :disabled="model.length <= 1"
        :aria-label="`Retirer la classe ${entry.Name || index + 1}`"
        @click="remove(index)"
      />
    </div>

    <div class="flex flex-wrap items-center justify-between gap-3">
      <UButton
        color="neutral"
        variant="outline"
        size="sm"
        icon="i-lucide-plus"
        :disabled="total >= maxAdventurerLevel || model.length >= characterClasses.length"
        @click="add"
      >
        Ajouter une classe
      </UButton>
      <p class="text-sm text-muted">
        Niveau d'aventurier : <span class="font-semibold text-default">{{ total }}</span>
      </p>
    </div>
  </div>
</template>

<script setup lang="ts">
// Édition de la liste des classes d'un personnage : chaque classe porte son niveau et sa sous-classe,
// le niveau d'aventurier est leur somme (plafonnée à 20 comme côté API)
const model = defineModel<CharacterClass[]>({ required: true })

const total = computed(() => adventurerLevel(model.value))

// Niveau maximal d'une classe : ce que laissent les niveaux des autres classes sous le plafond
const maxLevelFor = (index: number) => maxAdventurerLevel - (total.value - (model.value[index]?.Level ?? 0))

// Classes proposées : celles des règles pas encore prises par une autre ligne, plus la valeur actuelle de la
// ligne (qui peut être une classe personnalisée déjà enregistrée sur la fiche)
const itemsFor = (current: string) => {
  const taken = new Set(model.value.map(({ Name }) => Name))
  const available = characterClasses.filter(name => name === current || !taken.has(name))
  return current && !(characterClasses as readonly string[]).includes(current) ? [current, ...available] : [...available]
}

function add() {
  model.value = [...model.value, { Name: '', Subclass: '', Level: 1 }]
}

function remove(index: number) {
  model.value = model.value.filter((_, i) => i !== index)
}
</script>
