<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, ref, watch } from 'vue'
import { storeToRefs } from 'pinia'
import { useI18n } from 'vue-i18n'
import { fieldLabel } from '@/data/field-labels'
import { useAppStore } from '@/stores/app'
import { normalizeSearch } from '@/utils/catalog'
import type { CountOption } from '@/types/exercise'

const props = defineProps<{
  open: boolean
  options: CountOption[]
  selected: string | null
  total: number
}>()
const emit = defineEmits<{ close: []; select: [value: string | null] }>()
const { t } = useI18n()
const app = useAppStore()
const { locale } = storeToRefs(app)
const dialog = ref<HTMLElement | null>(null)
const searchInput = ref<HTMLInputElement | null>(null)
const query = ref('')
let returnFocus: HTMLElement | null = null
let previousOverflow = ''

const filteredOptions = computed(() => {
  const normalized = normalizeSearch(query.value)
  if (!normalized) return props.options
  return props.options.filter((option) =>
    normalizeSearch(fieldLabel(option.value, locale.value)).includes(normalized),
  )
})

function close() {
  emit('close')
}

function select(value: string | null) {
  emit('select', value)
  emit('close')
}

function onKeydown(event: KeyboardEvent) {
  if (event.key === 'Escape') {
    event.preventDefault()
    close()
    return
  }
  if (event.key !== 'Tab' || !dialog.value) return
  const focusable = [
    ...dialog.value.querySelectorAll<HTMLElement>(
      'button:not(:disabled), input:not(:disabled), [tabindex]:not([tabindex="-1"])',
    ),
  ]
  if (!focusable.length) return
  const first = focusable[0]
  const last = focusable.at(-1)
  if (event.shiftKey && document.activeElement === first) {
    event.preventDefault()
    last?.focus()
  } else if (!event.shiftKey && document.activeElement === last) {
    event.preventDefault()
    first?.focus()
  }
}

watch(
  () => props.open,
  async (open) => {
    if (open) {
      returnFocus = document.activeElement as HTMLElement | null
      previousOverflow = document.body.style.overflow
      document.body.style.overflow = 'hidden'
      query.value = ''
      await nextTick()
      searchInput.value?.focus()
    } else {
      document.body.style.overflow = previousOverflow
      await nextTick()
      returnFocus?.focus()
    }
  },
)

onBeforeUnmount(() => {
  document.body.style.overflow = previousOverflow
})
</script>

<template>
  <Teleport to="body">
    <Transition name="sheet">
      <div v-if="open" class="sheet-backdrop" @click.self="close">
        <section
          ref="dialog"
          class="equipment-sheet"
          role="dialog"
          aria-modal="true"
          aria-labelledby="equipment-sheet-title"
          @keydown="onKeydown"
        >
          <div class="equipment-sheet__handle" aria-hidden="true"></div>
          <header>
            <h2 id="equipment-sheet-title">{{ t('explore.selectEquipment') }}</h2>
            <button type="button" :aria-label="t('common.close')" @click="close">×</button>
          </header>
          <label class="equipment-sheet__search">
            <span class="sr-only">{{ t('explore.equipmentSearch') }}</span>
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <circle cx="11" cy="11" r="6.5" />
              <path d="m16 16 5 5" />
            </svg>
            <input
              ref="searchInput"
              v-model="query"
              type="search"
              :placeholder="t('explore.equipmentSearch')"
            />
          </label>
          <div
            class="equipment-sheet__options"
            role="listbox"
            :aria-label="t('explore.equipmentFilter')"
          >
            <button
              v-if="!query"
              type="button"
              role="option"
              :aria-selected="selected === null"
              :class="{ active: selected === null }"
              @click="select(null)"
            >
              <span>{{ t('explore.allEquipment') }}</span
              ><small>{{ total }}</small
              ><strong aria-hidden="true">{{ selected === null ? '✓' : '' }}</strong>
            </button>
            <button
              v-for="option in filteredOptions"
              :key="option.value"
              type="button"
              role="option"
              :aria-selected="selected === option.value"
              :class="{ active: selected === option.value }"
              @click="select(option.value)"
            >
              <span>{{ fieldLabel(option.value, locale) }}</span
              ><small>{{ option.count }}</small
              ><strong aria-hidden="true">{{ selected === option.value ? '✓' : '' }}</strong>
            </button>
            <p v-if="!filteredOptions.length" role="status">{{ t('explore.noEquipmentMatch') }}</p>
          </div>
        </section>
      </div>
    </Transition>
  </Teleport>
</template>

<style scoped lang="scss">
.sheet-backdrop {
  position: fixed;
  z-index: 1000;
  inset: 0;
  display: grid;
  align-items: end;
  background: rgba(0, 0, 0, 0.68);
}
.equipment-sheet {
  width: 100%;
  max-height: min(78dvh, 720px);
  display: grid;
  grid-template-rows: auto auto auto minmax(0, 1fr);
  padding: 10px 16px max(16px, env(safe-area-inset-bottom));
  overflow: hidden;
  border: 1px solid var(--color-border);
  border-bottom: 0;
  border-radius: 24px 24px 0 0;
  background: var(--color-surface);
  box-shadow: var(--shadow-panel);
}
.equipment-sheet__handle {
  width: 48px;
  height: 4px;
  margin: 0 auto 12px;
  border-radius: var(--radius-pill);
  background: var(--color-text-faint);
}
header {
  display: flex;
  align-items: center;
  justify-content: space-between;
}
h2 {
  margin: 0;
  font-size: 24px;
}
header button {
  width: 44px;
  height: 44px;
  border: 0;
  border-radius: 50%;
  background: transparent;
  color: var(--color-text);
  font-size: 28px;
}
.equipment-sheet__search {
  min-height: 48px;
  display: flex;
  align-items: center;
  gap: 12px;
  margin: 12px 0;
  padding: 0 14px;
  border: 1px solid var(--color-border);
  border-radius: 12px;
  background: var(--color-bg-secondary);
}
.equipment-sheet__search svg {
  width: 20px;
  fill: none;
  stroke: var(--color-text-muted);
}
.equipment-sheet__search input {
  min-width: 0;
  flex: 1;
  border: 0;
  outline: 0;
  background: transparent;
  color: var(--color-text);
}
.equipment-sheet__options {
  display: grid;
  gap: 8px;
  overflow-y: auto;
}
.equipment-sheet__options button {
  min-height: 52px;
  display: grid;
  grid-template-columns: 1fr auto 24px;
  align-items: center;
  gap: 12px;
  padding: 0 16px;
  border: 1px solid var(--color-border);
  border-radius: 12px;
  background: var(--color-bg-secondary);
  color: var(--color-text);
  text-align: left;
}
.equipment-sheet__options button.active {
  border-color: var(--color-text);
  background: var(--color-text);
  color: var(--color-bg);
}
.equipment-sheet__options small {
  color: inherit;
  opacity: 0.65;
}
.equipment-sheet__options strong {
  text-align: center;
}
.equipment-sheet__options > p {
  padding: 32px 0;
  color: var(--color-text-muted);
  text-align: center;
}
.sheet-enter-active,
.sheet-leave-active {
  transition: opacity 220ms cubic-bezier(0.2, 0.8, 0.2, 1);
}
.sheet-enter-active .equipment-sheet,
.sheet-leave-active .equipment-sheet {
  transition: transform 220ms cubic-bezier(0.2, 0.8, 0.2, 1);
}
.sheet-enter-from,
.sheet-leave-to {
  opacity: 0;
}
.sheet-enter-from .equipment-sheet,
.sheet-leave-to .equipment-sheet {
  transform: translateY(32px);
}
.sr-only {
  position: absolute;
  width: 1px;
  height: 1px;
  margin: -1px;
  overflow: hidden;
  clip: rect(0, 0, 0, 0);
}
</style>
