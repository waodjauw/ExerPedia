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
// 鼠标按下后移动超过这个距离才算拖拽，否则当作普通点击
const DRAG_THRESHOLD = 6
let activePointer: number | null = null
let dragging = false
let suppressClick = false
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
  // 已经滚到头就不拦截，让页面照常上下滚动
  const atStart = element.scrollLeft <= 0
  const atEnd = element.scrollLeft + element.clientWidth >= element.scrollWidth - 1
  if ((event.deltaY < 0 && atStart) || (event.deltaY > 0 && atEnd)) return
  event.preventDefault()
  element.scrollLeft += event.deltaY
}

function onPointerDown(event: PointerEvent) {
  suppressClick = false
  // 只给鼠标做拖拽滚动；触屏 / 触控笔用浏览器原生的横向滑动
  if (event.pointerType !== 'mouse' || event.button !== 0) return
  activePointer = event.pointerId
  dragging = false
  pointerStart = event.clientX
  scrollStart = track.value?.scrollLeft ?? 0
}

function onPointerMove(event: PointerEvent) {
  if (event.pointerId !== activePointer || !track.value) return
  const delta = event.clientX - pointerStart
  if (!dragging) {
    if (Math.abs(delta) < DRAG_THRESHOLD) return
    dragging = true
    // 确认是拖拽之后再捕获指针。之前一按下就捕获，浏览器会把随后的 click 派发给轨道本身，
    // 按钮收不到点击——电脑端器械按钮「点了没反应」就是这个原因
    track.value.setPointerCapture(event.pointerId)
  }
  track.value.scrollLeft = scrollStart - delta
}

function onPointerUp(event: PointerEvent) {
  if (event.pointerId !== activePointer) return
  // 刚拖完松手时浏览器还会补发一次 click，别让它误选中某个器械
  suppressClick = dragging && event.type === 'pointerup'
  // click 紧跟在 pointerup 之后同步派发；万一没来，也别让这个标记拖到下一次键盘 / 点击操作
  if (suppressClick) setTimeout(() => (suppressClick = false), 0)
  activePointer = null
  dragging = false
}

function onClickCapture(event: MouseEvent) {
  if (!suppressClick) return
  suppressClick = false
  event.preventDefault()
  event.stopPropagation()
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

// 器械列表是异步加载的：组件先以空列表挂载，按钮渲染进来时轨道本身尺寸不变，ResizeObserver 不会触发，
// 「→」箭头会一直停在禁用状态。列表或语言（标签宽度）变化后重新算一次两端能否滚动
watch([() => props.options, locale], updateEdges, { flush: 'post' })

onMounted(() => {
  updateEdges()
  void document.fonts?.ready.then(updateEdges)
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
      @click.capture="onClickCapture"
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
