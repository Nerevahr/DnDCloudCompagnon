<template>
  <div class="mx-auto max-w-3xl p-4 pt-[calc(var(--safe-top)+1rem)] pb-[calc(var(--bottom-nav-height)+1rem)] md:p-8 lg:pt-8 lg:pb-8">
    <UButton
      to="/personnages"
      color="neutral"
      variant="link"
      icon="i-lucide-arrow-left"
      class="-ml-2 mb-4"
    >
      Personnages
    </UButton>

    <UAlert
      v-if="error"
      color="error"
      variant="subtle"
      :title="error.statusCode === 404 ? 'Personnage introuvable' : 'Impossible de charger le personnage'"
      :description="error.message"
    />
    <div
      v-else-if="!character"
      class="flex items-center justify-center gap-3 py-16 text-muted"
    >
      <UIcon
        name="i-lucide-loader-circle"
        class="size-5 animate-spin"
      />
      Chargement...
    </div>

    <div
      v-else
      class="space-y-4"
    >
      <div class="min-w-0">
        <div class="flex items-center gap-2">
          <h1 class="truncate text-2xl font-bold">
            {{ character.Name }}
          </h1>
          <UButton
            :to="`/personnages/${id}/edit`"
            color="neutral"
            variant="outline"
            size="sm"
            icon="i-lucide-pencil"
            aria-label="Modifier le personnage"
            title="Modifier le personnage"
            class="shrink-0"
          />
        </div>
        <p class="text-muted">
          {{ [character.Species, classesLabel(character.Classes, true)].filter(Boolean).join(' · ') }}
          · Niveau d'aventurier {{ character.Level }}
        </p>
        <p
          v-if="character.Background"
          class="text-sm text-muted"
        >
          Historique : {{ character.Background }}
        </p>
      </div>

    <dl class="grid grid-cols-2 gap-3 sm:grid-cols-3">
      <button
        type="button"
        class="rounded-lg border border-default p-3 text-center transition-colors hover:bg-elevated"
        :class="hitPointsAnimation && `hp-${hitPointsAnimation}`"
        @click="openHitPoints"
        @animationend="hitPointsAnimation = undefined"
      >
        <dt class="text-sm text-muted">
          Points de vie
        </dt>
        <dd class="text-2xl font-semibold">
          {{ character.HitPoints.Current }}/{{ character.HitPoints.Max }}<span
            v-if="character.HitPoints.Temporary > 0"
            class="text-warning"
          >+{{ character.HitPoints.Temporary }}</span>
        </dd>
      </button>
      <div
        v-for="stat in combatStats"
        :key="stat.label"
        class="rounded-lg border border-default p-3 text-center"
      >
        <dt class="text-sm text-muted">
          {{ stat.label }}
        </dt>
        <dd class="text-2xl font-semibold">
          {{ stat.value }}
        </dd>
      </div>
    </dl>

      <!-- États de jeu : chaque bouton s'active ou se désactive d'un toucher -->
      <div class="grid grid-cols-3 gap-3">
        <UButton
          v-for="flag in flags"
          :key="flag.key"
          :color="character[flag.key] ? 'primary' : 'neutral'"
          :variant="character[flag.key] ? 'solid' : 'outline'"
          :icon="flag.icon"
          :aria-pressed="!!character[flag.key]"
          :aria-label="flag.label"
          :title="flag.label"
          size="xl"
          block
          @click="toggleFlag(flag.key)"
        />
      </div>

      <!-- Jets de sauvegarde contre la mort : seulement à 0 PV. Toucher une case la coche jusqu'à elle, ou la décoche -->
      <section
        v-if="character.HitPoints.Current === 0"
        class="rounded-lg border border-default p-3"
      >
        <h2 class="mb-2 text-center text-sm text-muted">
          Jets de sauvegarde contre la mort
        </h2>
        <div
          v-for="row in deathSaveRows"
          :key="row.key"
          class="flex items-center justify-between gap-3 py-1"
          role="group"
          :aria-label="row.label"
        >
          <span class="font-semibold">{{ row.label }}</span>
          <div class="flex gap-3">
            <button
              v-for="index in 3"
              :key="index"
              type="button"
              class="size-7 rounded-full border-2 transition-colors"
              :class="index <= deathSaves[row.key] ? row.checked : 'border-accented'"
              :aria-pressed="index <= deathSaves[row.key]"
              :aria-label="`${row.label} ${index}`"
              @click="toggleDeathSave(row.key, index)"
            />
          </div>
        </div>
      </section>

      <USelect
        v-model="section"
        :items="sections"
        :icon="sectionIcon"
        class="w-full"
        aria-label="Section de la fiche"
      />

      <div v-show="section === 'abilities'">
        <dl class="mt-4 grid grid-cols-3 gap-x-3 gap-y-6 pb-3 sm:grid-cols-6">
          <div
            v-for="ability in abilities"
            :key="ability.key"
            role="button"
            tabindex="0"
            class="relative mx-auto aspect-[100/104] w-full max-w-28 cursor-pointer transition-transform hover:scale-105"
            @click="openAbilityRoll(ability)"
            @keydown.enter="openAbilityRoll(ability)"
          >
            <!-- Écusson : coins arrondis, pointe douce en bas, double filet -->
            <svg
              viewBox="0 0 100 104"
              class="absolute inset-0 size-full overflow-visible"
              fill="none"
              aria-hidden="true"
            >
              <path
                d="M16 2H84Q98 2 98 16V78Q98 84 92 87L56 101Q50 104 44 101L8 87Q2 84 2 78V16Q2 2 16 2Z"
                class="fill-(--ui-bg) stroke-(--ui-border-accented)"
                stroke-width="2.5"
                stroke-linejoin="round"
                vector-effect="non-scaling-stroke"
              />
              <path
                d="M18 8H82Q92 8 92 18V75Q92 79 89 81L53 95Q50 96 47 95L11 81Q8 79 8 75V18Q8 8 18 8Z"
                class="stroke-(--ui-border-accented)"
                stroke-width="1"
                stroke-linejoin="round"
                opacity="0.6"
                vector-effect="non-scaling-stroke"
              />
            </svg>
            <div class="absolute inset-x-0 bottom-[14%] top-[6%] flex flex-col items-center justify-center px-2">
              <dt class="max-w-full truncate text-[0.6rem] font-bold uppercase tracking-wider text-muted">
                {{ ability.label }}
              </dt>
              <dd class="mt-1 font-serif text-3xl font-bold leading-none">
                {{ abilityModifier(character.Abilities[ability.key]) }}
              </dd>
              <dd
                v-if="character.SavingThrows"
                class="mt-1.5 flex items-center gap-1 text-[0.65rem] text-muted"
                :title="character.SavingThrows[ability.key].Proficient ? 'Jet de sauvegarde maîtrisé' : 'Jet de sauvegarde'"
              >
                <span
                  class="size-1.5 shrink-0 rounded-full border border-accented"
                  :class="{ 'border-primary bg-primary': character.SavingThrows[ability.key].Proficient }"
                />
                JdS {{ signed(character.SavingThrows[ability.key].Bonus) }}
              </dd>
            </div>
            <dd class="absolute -bottom-3 left-1/2 min-w-10 -translate-x-1/2 rounded-full border-2 border-accented bg-default px-2 py-0.5 text-center text-sm font-semibold">
              {{ character.Abilities[ability.key] }}
            </dd>
          </div>
        </dl>

        <section
          v-if="skillGroups.length"
          class="mt-8"
        >
          <h3 class="mb-2 text-sm font-semibold uppercase tracking-wider text-muted">
            Compétences
          </h3>
          <div class="grid gap-x-6 gap-y-5 sm:grid-cols-2">
            <div
              v-for="group in skillGroups"
              :key="group.ability.key"
            >
              <h4 class="mb-1 flex items-baseline justify-between border-b-2 border-accented pb-1 text-xs font-bold uppercase tracking-wider">
                {{ group.ability.label }}
                <span class="text-muted">{{ group.ability.short }}</span>
              </h4>
              <ul>
                <li
                  v-for="skill in group.skills"
                  :key="skill.Key"
                  class="border-b border-default"
                >
                  <button
                    type="button"
                    class="flex w-full items-center gap-2 py-1.5 text-left transition-colors hover:bg-elevated"
                    @click="openSkillRoll(skill)"
                  >
                    <!-- Pastille : vide = non maîtrisée, pleine = maîtrise, pleine avec anneau = expertise -->
                    <span
                      class="size-3 shrink-0 rounded-full border-2 border-accented"
                      :class="{
                        'border-(--ui-text-highlighted) bg-(--ui-text-highlighted)': skill.Proficiency !== 'none',
                        'ring-2 ring-(--ui-text-highlighted) ring-offset-2 ring-offset-default': skill.Proficiency === 'expertise'
                      }"
                      :title="skill.Proficiency === 'expertise' ? 'Expertise' : skill.Proficiency === 'proficient' ? 'Maîtrise' : undefined"
                    />
                    <span class="w-8 shrink-0 text-right font-semibold tabular-nums">{{ signed(skill.Bonus) }}</span>
                    <span class="min-w-0 flex-1 truncate">{{ skillLabels[skill.Key] }}</span>
                  </button>
                </li>
              </ul>
            </div>
          </div>
        </section>
      </div>

      <div
        v-show="section === 'combat'"
        class="mt-4 space-y-6"
      >
        <section>
          <h2 class="mb-2 text-sm font-semibold uppercase tracking-wider text-muted">
            Armes
          </h2>
          <p
            v-if="!weapons.length"
            class="rounded-lg border border-dashed border-default py-8 text-center text-muted"
          >
            Aucune arme dans l'inventaire.
          </p>
          <ul
            v-else
            class="divide-y divide-default rounded-lg border border-default"
          >
            <li
              v-for="weapon in weapons"
              :key="weapon.id"
              class="flex items-center justify-between gap-3 px-3 py-2"
            >
              <div class="min-w-0">
                <p class="truncate">
                  {{ weapon.name }}
                </p>
                <p class="text-sm text-muted">
                  {{ weapon.damage }} {{ weapon.damageType }}
                </p>
              </div>
              <button
                type="button"
                class="shrink-0 rounded-lg border border-default px-3 py-1 text-center transition-colors hover:bg-elevated"
                :aria-label="`Jet d'attaque ${weapon.name}`"
                @click="openRoll(`${weapon.name} (${signed(weapon.attack)})`, [{ label: 'Attaque', bonus: weapon.attack }])"
              >
                <span class="block text-lg font-semibold tabular-nums">{{ signed(weapon.attack) }}</span>
                <span class="block text-xs text-muted">{{ weapon.ability }}</span>
              </button>
            </li>
          </ul>
        </section>

        <section>
          <h2 class="mb-2 text-sm font-semibold uppercase tracking-wider text-muted">
            Sorts mineurs offensifs
          </h2>
          <p
            v-if="!attackCantrips.length"
            class="rounded-lg border border-dashed border-default py-8 text-center text-muted"
          >
            Aucun sort mineur offensif préparé.
          </p>
          <ul
            v-else
            class="divide-y divide-default rounded-lg border border-default"
          >
            <li
              v-for="cantrip in attackCantrips"
              :key="cantrip.id"
              class="flex items-center justify-between gap-3 px-3 py-2"
            >
              <div class="min-w-0">
                <p class="truncate">
                  {{ cantrip.name }}
                </p>
                <p class="text-sm text-muted">
                  {{ cantrip.damage }} {{ cantrip.damageType }}
                </p>
              </div>
              <button
                v-if="cantrip.attack !== undefined"
                type="button"
                class="shrink-0 rounded-lg border border-default px-3 py-1 text-center transition-colors hover:bg-elevated"
                :aria-label="`Jet d'attaque ${cantrip.name}`"
                @click="openRoll(`${cantrip.name} (${signed(cantrip.attack)})`, [{ label: 'Attaque de sort', bonus: cantrip.attack }])"
              >
                <span class="block text-lg font-semibold tabular-nums">{{ signed(cantrip.attack) }}</span>
                <span class="block text-xs text-muted">Attaque</span>
              </button>
              <div
                v-else
                class="shrink-0 rounded-lg border border-default px-3 py-1 text-center"
              >
                <span class="block text-lg font-semibold tabular-nums">DD {{ cantrip.saveDC }}</span>
                <span class="block text-xs text-muted">Sauv. {{ cantrip.saveAbility }}</span>
              </div>
            </li>
          </ul>
        </section>
      </div>

      <div v-show="section === 'spells'">
        <div
          v-for="block in spellcastingBlocks"
          :key="block.title"
          class="mt-6"
        >
          <p class="mb-2 text-sm text-muted">
            {{ block.title }}
          </p>
          <dl class="grid grid-cols-3 gap-3">
            <div
              v-for="stat in block.stats"
              :key="stat.label"
              class="flex flex-col rounded-lg border border-default p-3 text-center"
            >
              <!-- Le titre prend la hauteur restante : qu'il tienne sur une ou deux lignes, le séparateur
                   et les valeurs restent alignés d'un bloc à l'autre -->
              <dt class="flex flex-1 items-center justify-center pb-2 text-xs text-muted sm:text-sm">
                {{ stat.label }}
              </dt>
              <dd class="border-t border-default pt-2 text-2xl font-semibold">
                {{ stat.value }}
              </dd>
            </div>
          </dl>
        </div>
        <UButton
          icon="i-lucide-book-open-check"
          color="neutral"
          variant="outline"
          block
          class="mt-4"
          @click="openSpellPicker"
        >
          Préparer les sorts
        </UButton>
        <UAlert
          v-if="spellsError"
          color="error"
          variant="subtle"
          class="mt-4"
          title="Impossible de charger les sorts"
          :description="spellsError.message"
        />
        <p
          v-else-if="!character.Spells?.length"
          class="mt-4 rounded-lg border border-dashed border-default py-10 text-center text-muted"
        >
          Aucun sort préparé.
        </p>
        <div
          v-else-if="spellsStatus === 'pending'"
          class="mt-4 flex items-center justify-center gap-3 py-10 text-muted"
        >
          <UIcon
            name="i-lucide-loader-circle"
            class="size-5 animate-spin"
          />
          Chargement...
        </div>
        <div
          v-else
          class="mt-6 space-y-4"
        >
          <section
            v-for="group in spellGroups"
            :key="group.level"
          >
            <div class="mb-1 flex items-center justify-between gap-3">
              <h3 class="text-sm font-semibold uppercase tracking-wider text-muted">
                {{ spellLevelLabel(group.level) }}
              </h3>
              <!-- Emplacements : une case pleine = disponible, vide = dépensé. Toucher une case la bascule -->
              <div
                v-if="slotTotal(group.level)"
                class="flex items-center gap-1.5"
                role="group"
                :aria-label="`Emplacements de niveau ${group.level}`"
              >
                <button
                  v-for="index in slotTotal(group.level)"
                  :key="index"
                  type="button"
                  class="size-5 rounded-full border-2 border-accented transition-colors"
                  :class="index <= slotsUsed(group.level) ? 'bg-transparent' : 'bg-primary border-primary'"
                  :aria-pressed="index > slotsUsed(group.level)"
                  :aria-label="`Emplacement ${index} : ${index <= slotsUsed(group.level) ? 'dépensé' : 'disponible'}`"
                  @click="toggleSlot(group.level, index)"
                />
              </div>
            </div>
            <ul class="divide-y divide-default rounded-lg border border-default">
              <li
                v-for="spell in group.spells"
                :key="spell.id"
              >
                <button
                  type="button"
                  class="flex w-full items-center justify-between gap-3 px-3 py-2 text-left transition-colors hover:bg-elevated"
                  @click="openSpellDetail(spell)"
                >
                  <span class="min-w-0 truncate">{{ spell.Name }}</span>
                  <span class="shrink-0 text-sm text-muted">{{ spell.School }}</span>
                </button>
              </li>
            </ul>
          </section>
        </div>
      </div>

      <div v-show="section === 'inventory'">
        <button
          type="button"
          class="mt-4 flex w-full items-center gap-4 rounded-lg border border-default p-4 text-left transition-colors hover:bg-elevated"
          aria-label="Modifier les pièces d'or"
          @click="openGold"
        >
          <UIcon
            name="i-lucide-coins"
            class="size-8 shrink-0 text-warning"
          />
          <div>
            <p class="text-sm text-muted">
              Pièces d'or
            </p>
            <p class="text-2xl font-semibold tabular-nums">
              {{ formatGold(character.Gold ?? 0) }}
            </p>
          </div>
        </button>

        <section class="mt-4 rounded-lg border border-default p-4">
          <h2 class="mb-3 font-semibold">
            Équipement
          </h2>
          <div class="grid gap-3 sm:grid-cols-3">
            <UFormField
              v-for="slot in equipmentFields"
              :key="slot.key"
              :label="slot.label"
            >
              <USelect
                :model-value="slot.value"
                :items="slot.options"
                :icon="slot.icon"
                :disabled="savingEquipment || slot.options.length === 1"
                class="w-full"
                @update:model-value="equip(slot.key, $event)"
              />
            </UFormField>
          </div>
        </section>

        <UButton
          icon="i-lucide-plus"
          color="neutral"
          variant="outline"
          block
          class="mt-4"
          @click="openItemPicker"
        >
          Ajouter des objets
        </UButton>
        <UAlert
          v-if="itemsError"
          color="error"
          variant="subtle"
          class="mt-4"
          title="Impossible de charger les objets"
          :description="itemsError.message"
        />
        <p
          v-if="!inventory.length"
          class="mt-4 rounded-lg border border-dashed border-default py-10 text-center text-muted"
        >
          Inventaire vide.
        </p>
        <ul
          v-else
          class="mt-4 divide-y divide-default rounded-lg border border-default"
        >
          <li
            v-for="item in inventory"
            :key="item.id"
            class="flex items-center justify-between gap-3 px-3 py-2"
          >
            <div class="min-w-0">
              <p class="truncate">
                {{ item.name }}
              </p>
              <p class="text-sm text-muted">
                {{ item.type }}
              </p>
            </div>
            <span class="shrink-0 font-semibold tabular-nums">× {{ item.quantity }}</span>
          </li>
        </ul>
      </div>

      <UCard v-if="character.Notes">
        <template #header>
          <h2 class="font-semibold">
            Notes
          </h2>
        </template>
        <p class="whitespace-pre-wrap">
          {{ character.Notes }}
        </p>
      </UCard>
    </div>

    <!-- Détail d'un sort : même fiche que dans le compendium -->
    <UModal
      v-model:open="spellDetailOpen"
      :title="detailedSpell?.Name ?? 'Sort'"
    >
      <template #content>
        <ResourceDetail
          v-if="detailedSpell"
          :key="detailedSpell.id"
          :resource="spellResource"
          :id="detailedSpell.id"
          :summary-name="detailedSpell.Name"
          class="overflow-y-auto"
          @close="spellDetailOpen = false"
        />
      </template>
    </UModal>

    <SpellPicker
      v-if="character"
      v-model:open="spellPickerOpen"
      :spells="spellList?.spells ?? []"
      :prepared="character.Spells ?? []"
      :character-classes="character.Classes"
      :loading="spellsStatus === 'pending'"
      :saving="savingSpells"
      :save-error="spellPickerError"
      @save="saveSpells"
    />

    <ItemPicker
      v-if="character"
      v-model:open="itemPickerOpen"
      :items="itemList?.items ?? []"
      :owned="character.Items ?? []"
      :loading="itemsStatus === 'pending'"
      :load-error="Boolean(itemsError)"
      :saving="savingItems"
      :save-error="itemPickerError"
      @add="addItems"
    />

    <UModal
      v-model:open="rollOpen"
      :title="roll?.title ?? 'Jet'"
      :ui="{ content: 'max-w-xs' }"
    >
      <template #body>
        <div class="space-y-4">
          <UInputNumber
            v-if="diceMode === 'manual'"
            v-model="rollValue"
            :min="1"
            :max="20"
            placeholder="Jet de d20"
            aria-label="Résultat du d20"
            class="w-full"
          />
          <UButton
            v-else
            color="neutral"
            variant="outline"
            icon="i-lucide-dices"
            block
            @click="rollValue = rollD20()"
          >
            Relancer
          </UButton>
          <D20
            v-if="rollValue"
            :value="rollValue"
            class="mx-auto size-24"
          />
          <div
            v-if="roll && rollValue"
            class="space-y-3"
          >
            <p
              v-for="line in roll.lines"
              :key="line.label"
              class="text-center"
            >
              <span
                v-if="roll.lines.length > 1"
                class="block text-xs uppercase tracking-wider text-muted"
              >{{ line.label }}</span>
              <span class="text-3xl font-bold tabular-nums">{{ rollValue + line.bonus }}</span>
              <span class="block text-sm text-muted tabular-nums">
                {{ rollValue }} {{ line.bonus < 0 ? '−' : '+' }} {{ Math.abs(line.bonus) }}
              </span>
            </p>
          </div>
        </div>
      </template>
    </UModal>

    <UModal
      v-model:open="goldOpen"
      title="Pièces d'or"
      :ui="{ content: 'max-w-xs' }"
    >
      <template #body>
        <form
          class="space-y-3"
          @submit.prevent="saveGold"
        >
          <UInputNumber
            v-model="goldAmount"
            :min="0"
            :max="999999999.99"
            :step="0.01"
            :format-options="{ minimumFractionDigits: 2, maximumFractionDigits: 2 }"
            :disabled="savingGold"
            aria-label="Montant en pièces d'or"
            class="w-full"
            autofocus
          />
          <!-- Suggestions : ajustent le montant du champ, l'enregistrement reste à valider -->
          <div class="flex flex-wrap gap-2">
            <UButton
              v-for="suggestion in goldSuggestions"
              :key="suggestion.label"
              type="button"
              color="neutral"
              variant="outline"
              size="sm"
              :disabled="savingGold"
              @click="applyGoldSuggestion(suggestion)"
            >
              {{ suggestion.label }}
            </UButton>
          </div>
          <p
            v-if="goldError"
            class="text-sm text-error"
          >
            {{ goldError }}
          </p>
          <UButton
            type="submit"
            icon="i-lucide-check"
            block
            aria-label="Enregistrer"
            title="Enregistrer"
            :loading="savingGold"
            :disabled="goldAmount === undefined"
          />
        </form>
      </template>
    </UModal>

    <UModal
      v-model:open="hitPointsOpen"
      title="Points de vie"
      :ui="{ header: 'hidden', content: 'max-w-xs' }"
    >
      <template #body>
        <div class="space-y-3">
          <UInputNumber
            v-model="amount"
            :min="1"
            :max="9999"
            :disabled="applying"
            aria-label="Montant"
            class="w-full"
            @keydown.enter="apply('damage')"
          />
          <div class="grid grid-cols-3 gap-2">
            <UButton
              color="error"
              icon="i-lucide-swords"
              block
              aria-label="Infliger des dégâts"
              title="Infliger des dégâts"
              :loading="applying"
              :disabled="!amount"
              @click="apply('damage')"
            />
            <UButton
              color="success"
              icon="i-lucide-heart-pulse"
              block
              aria-label="Soigner"
              title="Soigner"
              :loading="applying"
              :disabled="!amount"
              @click="apply('heal')"
            />
            <UButton
              color="warning"
              icon="i-lucide-shield-plus"
              block
              aria-label="Gagner des PV temporaires"
              title="Gagner des PV temporaires"
              :loading="applying"
              :disabled="!amount"
              @click="apply('temp')"
            />
          </div>
        </div>
        <p
          v-if="hitPointsError"
          class="mt-2 text-sm text-error"
        >
          {{ hitPointsError }}
        </p>
      </template>
    </UModal>
  </div>
</template>

<script setup lang="ts">
const id = String(useRoute().params.id)
const api = useCharactersApi()
const toast = useToast()

const { data: character, error } = useFetch<Character>(`${api.base}/${id}`, { ...api.options, key: `character-${id}` })

// Sections de la fiche, choisies dans la liste déroulante. Aptitudes et Infos diverses
// sont des emplacements vides, à remplir plus tard.
const sections = [
  { label: 'Caractéristiques', value: 'abilities', icon: 'i-lucide-shield' },
  { label: 'Combat', value: 'combat', icon: 'i-lucide-swords' },
  { label: 'Sorts', value: 'spells', icon: 'i-lucide-wand-sparkles' },
  { label: 'Aptitudes', value: 'features', icon: 'i-lucide-sparkles' },
  { label: 'Inventaire', value: 'inventory', icon: 'i-lucide-backpack' },
  { label: 'Infos diverses', value: 'misc', icon: 'i-lucide-info' }
]
const section = ref('abilities')
// Icône de la section choisie, affichée dans le champ fermé
const sectionIcon = computed(() => sections.find(item => item.value === section.value)?.icon)

const { data: spellList, status: spellsStatus, error: spellsError } = useSpellList()

// Sorts du personnage, regroupés par niveau (la liste du compendium est déjà triée par niveau puis par nom)
const spellGroups = computed(() => {
  const owned = new Set(character.value?.Spells ?? [])
  const groups: { level: number, spells: SpellSummary[] }[] = []
  for (const spell of spellList.value?.spells ?? []) {
    if (!owned.has(spell.id)) continue
    const group = groups.find(g => g.level === spell.Level)
    if (group) group.spells.push(spell)
    else groups.push({ level: spell.Level, spells: [spell] })
  }
  return groups
})

// Détail d'un sort préparé (popup)
const spellResource = resourceTypes.find(type => type.slug === 'spells')!
const spellDetailOpen = ref(false)
const detailedSpell = ref<SpellSummary>()

function openSpellDetail(spell: SpellSummary) {
  detailedSpell.value = spell
  spellDetailOpen.value = true
}

// Sélection des sorts préparés (popup)
const spellPickerOpen = ref(false)
const savingSpells = ref(false)
const spellPickerError = ref('')

function openSpellPicker() {
  spellPickerError.value = ''
  spellPickerOpen.value = true
}

async function saveSpells(ids: string[]) {
  savingSpells.value = true
  spellPickerError.value = ''
  try {
    character.value = await api.update(id, { Spells: ids })
    spellPickerOpen.value = false
  } catch {
    spellPickerError.value = 'Enregistrement impossible, réessayez.'
  } finally {
    savingSpells.value = false
  }
}

// Inventaire : noms et types repris du compendium (à défaut, l'identifiant), triés par nom
const { data: itemList, status: itemsStatus, error: itemsError } = useItemList()

const inventory = computed(() => {
  const known = new Map(itemList.value?.items.map(item => [item.id, item]))
  return (character.value?.Items ?? [])
    .map(({ Id, Quantity }) => ({ id: Id, name: known.get(Id)?.Name ?? Id, type: known.get(Id)?.Type, quantity: Quantity }))
    .sort((a, b) => a.name.localeCompare(b.name, 'fr'))
})

// Armes de l'inventaire. Bonus d'attaque : modificateur de FOR (corps à corps) ou de DEX (distance), le meilleur des deux
// pour une arme à Finesse, plus le bonus de maîtrise (on suppose la maîtrise de l'arme). Les dégâts ajoutent le même modificateur.
const weapons = computed(() => {
  const scores = character.value?.Abilities
  if (!scores) return []
  const proficiency = character.value?.ProficiencyBonus ?? 0
  const strength = abilityModifierValue(scores.Strength)
  const dexterity = abilityModifierValue(scores.Dexterity)
  const known = new Map(itemList.value?.items.map(item => [item.id, item]))
  return (character.value?.Items ?? [])
    .map(({ Id }) => known.get(Id))
    .filter((item): item is ItemSummary => item?.Type === 'Arme')
    .map((item) => {
      const finesse = item.WeaponProperties?.some(property => property.startsWith('Finesse'))
      const ranged = item.WeaponType?.includes('à distance')
      const useDexterity = ranged || (finesse && dexterity > strength)
      const modifier = useDexterity ? dexterity : strength
      const dice = item.DamageDice ?? ''
      return {
        id: item.id,
        name: item.Name,
        ability: useDexterity ? 'DEX' : 'FOR',
        attack: modifier + proficiency,
        damage: modifier ? `${dice} ${modifier > 0 ? '+' : '−'} ${Math.abs(modifier)}` : dice,
        damageType: item.DamageType ?? ''
      }
    })
    .sort((a, b) => a.name.localeCompare(b.name, 'fr'))
})

// Sorts mineurs offensifs préparés : la liste du compendium ne donne pas leurs dégâts, on charge donc leur détail
interface SpellDetail {
  id: string
  Name: string
  Classes: string[]
  Description: string
  MinorSpellImprovement: string
  RequiresSavingThrow: boolean
  SavingThrowStat: string
  DamageAmount: string
  AlternateDamageAmount: string
}

const offensiveCantripIds = computed(() => {
  const owned = new Set(character.value?.Spells ?? [])
  return (spellList.value?.spells ?? [])
    .filter(spell => spell.Level === 0 && spell.Tags?.includes('damage') && owned.has(spell.id))
    .map(spell => spell.id)
})

const { data: cantripDetails } = useAsyncData(
  `character-cantrips-${id}`,
  () => Promise.all(offensiveCantripIds.value.map(spellId =>
    $fetch<SpellDetail>(`${useRuntimeConfig().public.apiBase}/api/v1/spells/${spellId}`, api.options)
  )),
  { watch: [offensiveCantripIds], default: () => [] }
)

// Les sorts mineurs gagnent un dé de dégâts aux niveaux 5, 11 et 17 (ou un rayon de plus pour Décharge occulte)
const cantripDiceMultiplier = (level: number) => (level >= 17 ? 4 : level >= 11 ? 3 : level >= 5 ? 2 : 1)

// Type de dégâts d'après la description (ex: « 1d8 dégâts radiants » → Radiant, « 1d6 dégâts d'acide » → Acide)
function damageTypeOf(description: string) {
  const match = /\d+d\d+ dégâts (du type de votre choix|(?:de |d')?(\p{L}+))/u.exec(description)
  if (!match) return ''
  if (!match[2]) return 'Au choix'
  const type = match[2].replace(/(ants|iques)$/, s => s.slice(0, -1))
  return type.charAt(0).toUpperCase() + type.slice(1)
}

const attackCantrips = computed(() => {
  const spellcasting = character.value?.Spellcasting
  if (!spellcasting) return []
  const multiplier = cantripDiceMultiplier(character.value?.Level ?? 1)
  return (cantripDetails.value ?? [])
    .filter(spell => spell.DamageAmount)
    .map((spell) => {
      // Multiclassage : statistiques de la classe qui donne accès au sort
      const stats = spellcasting.ByClass?.find(entry => spell.Classes.includes(entry.Class)) ?? spellcasting.ByClass?.[0] ?? spellcasting
      const beams = /rayons/.test(spell.MinorSpellImprovement)
      const scale = (dice: string) => (beams ? dice : dice.replace(/^(\d+)d/, (_, count) => `${Number(count) * multiplier}d`))
      const damage = scale(spell.DamageAmount)
      const alternate = spell.AlternateDamageAmount ? ` (ou ${scale(spell.AlternateDamageAmount)})` : ''
      return {
        id: spell.id,
        name: spell.Name,
        damage: `${damage}${alternate}${beams && multiplier > 1 ? ` × ${multiplier} rayons` : ''}`,
        damageType: damageTypeOf(spell.Description),
        attack: spell.RequiresSavingThrow ? undefined : stats.AttackBonus,
        saveDC: stats.SaveDC,
        saveAbility: abilities.find(ability => ability.label === spell.SavingThrowStat)?.short ?? spell.SavingThrowStat
      }
    })
    .sort((a, b) => a.name.localeCompare(b.name, 'fr'))
})

// Équipement : chaque emplacement propose les objets de l'inventaire du bon type.
// Un même objet ne peut occuper les deux mains que s'il est possédé en deux exemplaires.
const noItem = 'none'
const equipmentFields = computed(() => {
  const equipment = character.value?.Equipment ?? {}
  return equipmentSlots.map((slot) => {
    const options = inventory.value
      .filter((item) => {
        const used = equipmentSlots.filter(other => other.key !== slot.key && equipment[other.key] === item.id).length
        return item.type && slot.types.includes(item.type) && item.quantity > used
      })
      .map(item => ({ label: item.name, value: item.id }))
    return { ...slot, value: equipment[slot.key] ?? noItem, options: [{ label: 'Aucun', value: noItem }, ...options] }
  })
})

const savingEquipment = ref(false)

async function equip(slot: EquipmentSlot, itemId: string) {
  const equipment: Equipment = { ...character.value?.Equipment, [slot]: itemId }
  if (itemId === noItem) delete equipment[slot]
  savingEquipment.value = true
  try {
    character.value = await api.update(id, { Equipment: equipment })
  } catch {
    toast.add({ title: 'Enregistrement impossible, réessayez.', color: 'error' })
  } finally {
    savingEquipment.value = false
  }
}

// Ajout d'objets (popup)
const itemPickerOpen = ref(false)
const savingItems = ref(false)
const itemPickerError = ref('')

function openItemPicker() {
  itemPickerError.value = ''
  itemPickerOpen.value = true
}

// Les quantités ajoutées se cumulent avec celles déjà possédées
async function addItems(added: InventoryItem[]) {
  const quantities = new Map(character.value?.Items?.map(item => [item.Id, item.Quantity]))
  for (const { Id, Quantity } of added) {
    quantities.set(Id, Math.min(maxItemQuantity, (quantities.get(Id) ?? 0) + Quantity))
  }
  savingItems.value = true
  itemPickerError.value = ''
  try {
    character.value = await api.update(id, { Items: [...quantities].map(([Id, Quantity]) => ({ Id, Quantity })) })
    itemPickerOpen.value = false
  } catch {
    itemPickerError.value = 'Enregistrement impossible, réessayez.'
  } finally {
    savingItems.value = false
  }
}

// Compétences regroupées par caractéristique (dans l'ordre de la feuille), puis par ordre alphabétique français.
// Les caractéristiques sans compétence (Constitution) n'ont pas de groupe.
const skillGroups = computed(() =>
  abilities
    .map(ability => ({
      ability,
      skills: skillKeysSorted
        .map(key => character.value?.Skills?.find(skill => skill.Key === key))
        .filter((skill): skill is SkillStat => skill?.Ability === ability.key)
    }))
    .filter(group => group.skills.length)
)

const slotTotal = (level: number) => character.value?.Spellcasting?.SpellSlots[level] ?? 0
const slotsUsed = (level: number) => Math.min(character.value?.SpellSlotsUsed?.[level] ?? 0, slotTotal(level))

// Toucher une case disponible dépense les emplacements jusqu'à elle ; toucher une case dépensée la libère
// (et les suivantes). Mise à jour immédiate, annulée si l'enregistrement échoue.
async function toggleSlot(level: number, index: number) {
  if (!character.value) return
  const previous = character.value.SpellSlotsUsed ?? {}
  const next = { ...previous, [level]: index <= slotsUsed(level) ? index - 1 : index }
  character.value = { ...character.value, SpellSlotsUsed: next }
  try {
    await api.update(id, { SpellSlotsUsed: next })
  } catch {
    character.value = { ...character.value, SpellSlotsUsed: previous }
    toast.add({ title: 'Enregistrement impossible', color: 'error', icon: 'i-lucide-triangle-alert' })
  }
}

const flags = [
  { key: 'Concentration', label: 'Concentration', icon: 'i-lucide-brain' },
  { key: 'HeroicInspiration', label: 'Inspiration héroïque', icon: 'i-lucide-sparkles' },
  { key: 'BonusHeroicInspiration', label: 'Inspiration bonus', icon: 'i-lucide-star' }
] as const

async function toggleFlag(key: typeof flags[number]['key']) {
  if (!character.value) return
  const previous = !!character.value[key]
  character.value = { ...character.value, [key]: !previous }
  try {
    await api.update(id, { [key]: !previous })
  } catch {
    character.value = { ...character.value, [key]: previous }
    toast.add({ title: 'Enregistrement impossible', color: 'error', icon: 'i-lucide-triangle-alert' })
  }
}

const deathSaveRows = [
  { key: 'Successes', label: 'Succès', checked: 'border-success bg-success' },
  { key: 'Failures', label: 'Échecs', checked: 'border-error bg-error' }
] as const
const deathSaves = computed(() => character.value?.DeathSaves ?? { Successes: 0, Failures: 0 })

// Même principe que les emplacements de sorts : mise à jour immédiate, annulée si l'enregistrement échoue
async function toggleDeathSave(key: 'Successes' | 'Failures', index: number) {
  if (!character.value) return
  const previous = deathSaves.value
  const next = { ...previous, [key]: index <= previous[key] ? index - 1 : index }
  character.value = { ...character.value, DeathSaves: next }
  try {
    await api.update(id, { DeathSaves: next })
  } catch {
    character.value = { ...character.value, DeathSaves: previous }
    toast.add({ title: 'Enregistrement impossible', color: 'error', icon: 'i-lucide-triangle-alert' })
  }
}

// Statistiques d'incantation : un bloc par classe qui incante (un seul sans multiclassage)
const spellcastingBlocks = computed(() => {
  const spellcasting = character.value?.Spellcasting
  if (!spellcasting) return []
  const entries = spellcasting.ByClass ?? [{ Class: '', ...spellcasting }]
  return entries.map(entry => ({
    title: `${entry.Class ? `${entry.Class} · ` : ''}Caractéristique d'incantation : ${abilities.find(a => a.key === entry.Ability)?.label}`,
    stats: [
      { label: 'Modificateur', value: signed(entry.Modifier) },
      { label: 'DD de sauvegarde', value: entry.SaveDC },
      { label: 'Bonus d\'attaque', value: signed(entry.AttackBonus) }
    ]
  }))
})

const combatStats = computed(() => {
  const bonus = character.value?.ProficiencyBonus
  return [
    { label: 'Classe d\'armure', value: character.value?.ArmorClass ?? 0 },
    { label: 'Bonus de maîtrise', value: bonus === undefined ? '' : `+${bonus}` }
  ]
})

// Jets : on saisit le résultat du d20 (1 à 20) et la modale affiche le total avec chaque bonus applicable
const { diceMode } = useDiceMode()
const rollOpen = ref(false)
const roll = ref<{ title: string, lines: { label: string, bonus: number }[] }>()
const rollValue = ref<number>()

function openRoll(title: string, lines: { label: string, bonus: number }[]) {
  roll.value = { title, lines }
  // Mode application : le d20 est tiré tout de suite, sans rien demander au joueur
  rollValue.value = diceMode.value === 'app' ? rollD20() : undefined
  rollOpen.value = true
}

const openSkillRoll = (skill: SkillStat) =>
  openRoll(`${skillLabels[skill.Key]} (${signed(skill.Bonus)})`, [{ label: 'Compétence', bonus: skill.Bonus }])

function openAbilityRoll(ability: typeof abilities[number]) {
  if (!character.value) return
  const modifier = abilityModifierValue(character.value.Abilities[ability.key])
  const lines = [{ label: 'Caractéristique', bonus: modifier }]
  const save = character.value.SavingThrows?.[ability.key]
  if (save) lines.push({ label: 'Jet de sauvegarde', bonus: save.Bonus })
  openRoll(`${ability.label} (${signed(modifier)})`, lines)
}

// Édition directe du montant d'or (valeur absolue, 2 décimales)
const goldOpen = ref(false)
const goldAmount = ref<number>()
const savingGold = ref(false)
const goldError = ref('')

function openGold() {
  goldAmount.value = character.value?.Gold ?? 0
  goldError.value = ''
  goldOpen.value = true
}

// « delta » ajoute au montant du champ (jamais sous 0) ; sans delta, le montant est remis à zéro
const goldSuggestions = [
  { label: 'Vider' },
  { label: '−10', delta: -10 },
  { label: '−1', delta: -1 },
  { label: '+1', delta: 1 },
  { label: '+10', delta: 10 }
]

function applyGoldSuggestion({ delta }: { delta?: number }) {
  const next = delta === undefined ? 0 : (goldAmount.value ?? 0) + delta
  goldAmount.value = Math.max(0, Math.round(next * 100) / 100)
}

async function saveGold() {
  if (goldAmount.value === undefined) return
  savingGold.value = true
  goldError.value = ''
  try {
    // Arrondi au centième : évite les erreurs de flottants du champ numérique
    character.value = await api.update(id, { Gold: Math.round(goldAmount.value * 100) / 100 })
    goldOpen.value = false
  } catch {
    goldError.value = 'Enregistrement impossible, réessayez.'
  } finally {
    savingGold.value = false
  }
}

const hitPointsOpen = ref(false)
const amount = ref<number>(1)
const applying = ref(false)
const hitPointsError = ref('')
// Animation jouée sur la tuile des PV après un changement (retirée à la fin de l'animation)
const hitPointsAnimation = ref<'damage' | 'heal' | 'temp'>()

function openHitPoints() {
  amount.value = 1
  hitPointsError.value = ''
  hitPointsOpen.value = true
}

// Règles D&D : les dégâts épuisent d'abord les PV temporaires puis les PV actuels (jamais sous 0) ;
// les soins montent jusqu'au maximum et n'affectent pas les PV temporaires ;
// les PV temporaires ne se cumulent pas (on garde le plus élevé).
async function apply(kind: 'damage' | 'heal' | 'temp') {
  if (!character.value || !amount.value) return
  const { Current, Max, Temporary } = character.value.HitPoints
  let next = { Current, Temporary }
  if (kind === 'damage') {
    const absorbed = Math.min(Temporary, amount.value)
    next = { Temporary: Temporary - absorbed, Current: Math.max(0, Current - (amount.value - absorbed)) }
  } else if (kind === 'heal') {
    next = { Temporary, Current: Math.min(Max, Current + amount.value) }
  } else {
    // Les PV temporaires ne se cumulent pas : on garde la valeur la plus haute entre l'ancienne et la nouvelle
    next = { Current, Temporary: Math.max(Temporary, amount.value) }
  }

  applying.value = true
  hitPointsError.value = ''
  try {
    character.value = await api.update(id, { HitPoints: next })
    await clearNuxtData('characters')
    hitPointsOpen.value = false
    // Retire puis repose la classe pour rejouer l'animation même si c'est la même que la précédente
    hitPointsAnimation.value = undefined
    await nextTick()
    hitPointsAnimation.value = kind
  } catch {
    hitPointsError.value = 'Mise à jour impossible, réessayez.'
  } finally {
    applying.value = false
  }
}

useHead({ title: () => character.value?.Name ?? 'Personnage' })
</script>

<style scoped>
.hp-damage {
  animation: hp-damage 0.5s ease-out;
}
.hp-heal {
  animation: hp-heal 0.7s ease-out;
}
.hp-temp {
  animation: hp-temp 0.7s ease-out;
}

@keyframes hp-damage {
  0%, 100% { transform: translateX(0); }
  15%, 45%, 75% { transform: translateX(-5px); }
  30%, 60%, 90% { transform: translateX(5px); }
  0% { box-shadow: 0 0 0 0 color-mix(in oklab, var(--ui-error) 60%, transparent); }
  100% { box-shadow: 0 0 0 10px transparent; }
}

@keyframes hp-heal {
  0% { transform: scale(1); box-shadow: 0 0 0 0 color-mix(in oklab, var(--ui-success) 60%, transparent); }
  30% { transform: scale(1.06); }
  100% { transform: scale(1); box-shadow: 0 0 0 14px transparent; }
}

@keyframes hp-temp {
  0% { transform: scale(1); box-shadow: 0 0 0 0 color-mix(in oklab, var(--ui-warning) 60%, transparent); }
  30% { transform: scale(1.06); }
  100% { transform: scale(1); box-shadow: 0 0 0 14px transparent; }
}

@media (prefers-reduced-motion: reduce) {
  .hp-damage,
  .hp-heal,
  .hp-temp {
    animation: none;
  }
}
</style>
