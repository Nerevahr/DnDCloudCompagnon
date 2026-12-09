<template>
  <div class="space-y-4">
    <!-- Mode manuel : le joueur lance ses propres dés et saisit le résultat, sans avantage ni désavantage -->
    <UInputNumber
      v-if="diceMode === 'manual'"
      :model-value="dice.first"
      :min="1"
      :max="20"
      placeholder="Jet de d20"
      aria-label="Résultat du d20"
      class="w-full"
      @update:model-value="dice.setFirst"
    />
    <UButton
      v-else
      color="neutral"
      variant="outline"
      icon="i-lucide-dices"
      block
      @click="dice.reroll()"
    >
      Relancer
    </UButton>

    <!-- Avantage / désavantage : seulement quand l'application tire les dés -->
    <div
      v-if="diceMode === 'app'"
      class="grid grid-cols-2 gap-2"
    >
      <UButton
        v-for="option in options"
        :key="option.mode"
        :color="dice.mode === option.mode ? 'primary' : 'neutral'"
        :variant="dice.mode === option.mode ? 'solid' : 'outline'"
        :icon="option.icon"
        :aria-pressed="dice.mode === option.mode"
        block
        @click="dice.toggleMode(option.mode)"
      >
        {{ option.label }}
      </UButton>
    </div>

    <!-- Avec deux dés, celui qui n'est pas retenu est estompé -->
    <div class="flex justify-center gap-4">
      <D20
        v-if="dice.first"
        :value="dice.first"
        :roll-id="dice.firstRolls"
        class="size-24 transition-opacity"
        :class="{ 'opacity-30': dice.mode !== 'normal' && dice.kept !== 0 }"
      />
      <D20
        v-if="dice.mode !== 'normal' && dice.second"
        :value="dice.second"
        :roll-id="dice.secondRolls"
        class="size-24 transition-opacity"
        :class="{ 'opacity-30': dice.kept !== 1 }"
      />
    </div>
  </div>
</template>

<script setup lang="ts">
defineProps<{ dice: ReturnType<typeof useD20Roll> }>()

const { diceMode } = useDiceMode()

const options = [
  { mode: 'advantage', label: 'Avantage', icon: 'i-lucide-chevrons-up' },
  { mode: 'disadvantage', label: 'Désavantage', icon: 'i-lucide-chevrons-down' }
] as const
</script>
