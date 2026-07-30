<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { storeToRefs } from 'pinia'
import { useI18n } from 'vue-i18n'
import { fieldLabel } from '@/data/field-labels'
import { useAppStore } from '@/stores/app'
import type { CountOption } from '@/types/exercise'

const props = defineProps<{ options: CountOption[]; selected: string | null }>()
const emit = defineEmits<{ select: [value: string | null] }>()
const { t } = useI18n()
const app = useAppStore()
const { locale } = storeToRefs(app)
const track = ref<HTMLElement | null>(null)
const optionButtons = ref<HTMLButtonElement[]>([])
const canScrollLeft = ref(false)
const canScrollRight = ref(false)
let dragging = false
let pointerStart = 0
let scrollStart = 0
let resizeObserver: ResizeObserver | undefined

const values = computed<(string | null)[]>(() => [null, ...props.options.map((item) => item.value)])
const selectedIndex = computed(() => Math.max(0, values.value.indexOf(props.selected)))

function updateEdges() {
  const element = track.value
  if (!element) return
  canScrollLeft.value = element.scrollLeft > 2
  canScrollRight.value = element.scrollLeft + element.clientWidth < element.scrollWidth - 2
}

function scrollSegment(direction: number) {
  track.value?.scrollBy({
    left: direction * Math.max(220, track.value.clientWidth * 0.68),
    behavior: 'smooth',
  })
}

function onWheel(event: WheelEvent) {
  const element = track.value
  if (!element || Math.abs(event.deltaY) <= Math.abs(event.deltaX)) return
  event.preventDefault()
  element.scrollLeft += event.deltaY
}

function onPointerDown(event: PointerEvent) {
  if (event.pointerType === 'mouse' && event.button !== 0) return
  dragging = true
  pointerStart = event.clientX
  scrollStart = track.value?.scrollLeft ?? 0
  track.value?.setPointerCapture(event.pointerId)
}

function onPointerMove(event: PointerEvent) {
  if (!dragging || !track.value) return
  track.value.scrollLeft = scrollStart - (event.clientX - pointerStart)
}

function onPointerUp() {
  dragging = false
}

function onKeydown(event: KeyboardEvent) {
  const current = optionButtons.value.indexOf(document.activeElement as HTMLButtonElement)
  if (current < 0) return
  let target = current
  if (event.key === 'ArrowRight') target = Math.min(optionButtons.value.length - 1, current + 1)
  else if (event.key === 'ArrowLeft') target = Math.max(0, current - 1)
  else if (event.key === 'Home') target = 0
  else if (event.key === 'End') target = optionButtons.value.length - 1
  else return
  event.preventDefault()
  optionButtons.value[target]?.focus()
}

watch(
  () => props.selected,
  async () => {
    await nextTick()
    optionButtons.value[selectedIndex.value]?.scrollIntoView({
      behavior: 'smooth',
      block: 'nearest',
      inline: 'nearest',
    })
  },
)

onMounted(() => {
  updateEdges()
  if (track.value) {
    resizeObserver = new ResizeObserver(updateEdges)
    resizeObserver.observe(track.value)
  }
})
onBeforeUnmount(() => resizeObserver?.disconnect())
</script>

<template>
  <div class="equipment-rail" :class="{ 'can-left': canScrollLeft, 'can-right': canScrollRight }">
    <button
      class="equipment-rail__arrow"
      type="button"
      :disabled="!canScrollLeft"
      :aria-label="t('explore.previousEquipment')"
      @click="scrollSegment(-1)"
    >
      ←
    </button>
    <div
      ref="track"
      class="equipment-rail__track"
      role="group"
      :aria-label="t('explore.equipmentFilter')"
      @scroll.passive="updateEdges"
      @wheel="onWheel"
      @pointerdown="onPointerDown"
      @pointermove="onPointerMove"
      @pointerup="onPointerUp"
      @pointercancel="onPointerUp"
      @keydown="onKeydown"
    >
      <button
        v-for="(value, index) in values"
        :key="value ?? 'all'"
        :ref="(element) => element && (optionButtons[index] = element as HTMLButtonElement)"
        type="button"
        :tabindex="index === selectedIndex ? 0 : -1"
        :class="{ active: selected === value }"
        :aria-pressed="selected === value"
        @click="emit('select', value)"
      >
        {{ value ? fieldLabel(value, locale) : t('explore.allEquipment') }}
      </button>
    </div>
    <button
      class="equipment-rail__arrow"
      type="button"
      :disabled="!canScrollRight"
      :aria-label="t('explore.nextEquipment')"
      @click="scrollSegment(1)"
    >
      →
    </button>
  </div>
</template>

<style scoped lang="scss">
.equipment-rail {
  position: relative;
  display: grid;
  grid-template-columns: 44px minmax(0, 1fr) 44px;
  align-items: center;
  overflow: hidden;
  border: 1px solid var(--color-border);
  border-radius: 12px;
  background: var(--color-surface);
}
.equipment-rail::before,
.equipment-rail::after {
  content: '';
  position: absolute;
  z-index: 2;
  top: 0;
  bottom: 0;
  width: 44px;
  opacity: 0;
  pointer-events: none;
  transition: opacity var(--motion-fast);
}
.equipment-rail::before {
  left: 44px;
  background: linear-gradient(90deg, var(--color-surface), transparent);
}
.equipment-rail::after {
  right: 44px;
  background: linear-gradient(-90deg, var(--color-surface), transparent);
}
.equipment-rail.can-left::before,
.equipment-rail.can-right::after {
  opacity: 1;
}
.equipment-rail__arrow {
  position: relative;
  z-index: 3;
  min-width: 44px;
  min-height: 48px;
  border: 0;
  background: var(--color-surface);
  color: var(--color-text-muted);
  cursor: pointer;
}
.equipment-rail__arrow:disabled {
  opacity: 0.25;
  cursor: not-allowed;
}
.equipment-rail__track {
  display: flex;
  gap: 8px;
  padding: 8px 4px;
  overflow-x: auto;
  overscroll-behavior-inline: contain;
  scrollbar-width: none;
  cursor: grab;
}
.equipment-rail__track:active {
  cursor: grabbing;
}
.equipment-rail__track::-webkit-scrollbar {
  display: none;
}
.equipment-rail__track button {
  min-width: max-content;
  min-height: 40px;
  padding: 0 18px;
  border: 1px solid var(--color-border);
  border-radius: var(--radius-pill);
  background: transparent;
  color: var(--color-text-muted);
  font-size: 12px;
  cursor: pointer;
}
.equipment-rail__track button:hover {
  border-color: var(--color-border-strong);
  color: var(--color-text);
}
.equipment-rail__track button.active {
  border-color: var(--color-text);
  background: var(--color-text);
  color: var(--color-bg);
  font-weight: 700;
}
</style>
