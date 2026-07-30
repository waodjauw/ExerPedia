<script setup lang="ts">
import { computed, onBeforeUnmount, ref } from 'vue'
import { storeToRefs } from 'pinia'
import { useMediaQuery } from '@vueuse/core'
import { useI18n } from 'vue-i18n'
import { fieldLabel } from '@/data/field-labels'
import { useAssetUrl } from '@/composables/useAssetUrl'
import { useReducedMotion } from '@/composables/useReducedMotion'
import { useAppStore } from '@/stores/app'
import { localizedName } from '@/utils/catalog'
import type { ExerciseIndexItem } from '@/types/exercise'

const props = withDefaults(
  defineProps<{ exercise: ExerciseIndexItem; compact?: boolean; preview?: boolean }>(),
  { compact: false, preview: true },
)
const emit = defineEmits<{ open: [] }>()
const { t } = useI18n()
const app = useAppStore()
const { locale } = storeToRefs(app)
const reducedMotion = useReducedMotion()
const canPreview = useMediaQuery('(hover: hover) and (pointer: fine) and (min-width: 1200px)')
const previewing = ref(false)
const previewFailed = ref(false)
const imageFailed = ref(false)
let previewTimer: ReturnType<typeof setTimeout> | undefined

const displayName = computed(() => localizedName(props.exercise, locale.value))
const secondaryName = computed(() => {
  const secondary = locale.value === 'zh-CN' ? props.exercise.name.en : props.exercise.name.zh
  return secondary === displayName.value ? '' : secondary
})
const source = computed(() =>
  useAssetUrl(previewing.value && !previewFailed.value ? props.exercise.gif : props.exercise.image),
)

function beginPreview() {
  if (!props.preview || !canPreview.value || reducedMotion.value || previewFailed.value) return
  clearTimeout(previewTimer)
  previewTimer = setTimeout(() => {
    previewing.value = true
  }, 120)
}

function endPreview() {
  clearTimeout(previewTimer)
  previewing.value = false
}

function onMediaError() {
  if (previewing.value) {
    previewFailed.value = true
    previewing.value = false
  } else {
    imageFailed.value = true
  }
}

onBeforeUnmount(() => clearTimeout(previewTimer))
</script>

<template>
  <RouterLink
    class="exercise-card"
    :class="{ 'exercise-card--compact': compact }"
    :to="`/exercise/${exercise.id}`"
    :aria-label="`${t('explore.view')}: ${displayName}`"
    @mouseenter="beginPreview"
    @mouseleave="endPreview"
    @focus="beginPreview"
    @blur="endPreview"
    @click="emit('open')"
  >
    <div class="exercise-card__media">
      <img
        v-if="!imageFailed"
        :key="source"
        :src="source"
        alt=""
        loading="lazy"
        decoding="async"
        width="640"
        height="640"
        @error="onMediaError"
      />
      <div v-else class="exercise-card__fallback" role="img" :aria-label="t('explore.imageFailed')">
        <span aria-hidden="true">XP</span>
        <small>{{ t('explore.imageFailed') }}</small>
      </div>
      <span v-if="previewing" class="exercise-card__preview">GIF PREVIEW</span>
      <span v-if="!compact" class="exercise-card__id">NO. {{ exercise.id }}</span>
    </div>
    <div class="exercise-card__content">
      <div class="exercise-card__labels">
        <span>{{ fieldLabel(exercise.bodyPart, locale) }}</span>
        <i aria-hidden="true"></i>
        <span>{{ fieldLabel(exercise.equipment, locale) }}</span>
      </div>
      <h2 :title="displayName">{{ displayName }}</h2>
      <p v-if="secondaryName">{{ secondaryName }}</p>
      <span class="exercise-card__arrow" aria-hidden="true">↗</span>
    </div>
  </RouterLink>
</template>

<style scoped lang="scss">
.exercise-card {
  position: relative;
  min-width: 0;
  overflow: hidden;
  border: 1px solid var(--color-border);
  border-radius: 18px;
  background: var(--color-surface);
  transition:
    transform var(--motion-base) var(--ease-out),
    border-color var(--motion-fast),
    background var(--motion-fast),
    box-shadow var(--motion-base);
}
.exercise-card:hover,
.exercise-card:focus-visible {
  z-index: 1;
  border-color: var(--color-border-strong);
  background: var(--color-surface-hover);
  transform: translateY(-5px);
  box-shadow: var(--shadow-card);
}
.exercise-card:active {
  transform: scale(0.99);
}
.exercise-card__media {
  position: relative;
  aspect-ratio: 1.18;
  display: grid;
  place-items: center;
  overflow: hidden;
  border-bottom: 1px solid var(--color-border);
  background: radial-gradient(circle at 50% 48%, #292b2f 0, #111215 56%, #0b0c0e 100%);
}
.exercise-card__media::after {
  content: '';
  position: absolute;
  inset: 0;
  background: linear-gradient(
    145deg,
    rgba(255, 255, 255, 0.04),
    transparent 35%,
    rgba(0, 0, 0, 0.22)
  );
  pointer-events: none;
}
.exercise-card__media img {
  width: min(76%, 238px);
  height: min(76%, 238px);
  object-fit: contain;
  mix-blend-mode: screen;
  filter: grayscale(1) contrast(1.06);
  transition:
    transform var(--motion-slow) var(--ease-out),
    opacity var(--motion-fast);
}
.exercise-card:hover .exercise-card__media img {
  transform: scale(1.035);
}
.exercise-card__fallback {
  display: grid;
  justify-items: center;
  gap: 8px;
  color: var(--color-text-faint);
}
.exercise-card__fallback span {
  font-size: 40px;
  font-weight: 200;
}
.exercise-card__fallback small {
  font-size: 10px;
}
.exercise-card__id,
.exercise-card__preview {
  position: absolute;
  z-index: 2;
  top: 14px;
  padding: 6px 8px;
  border: 1px solid var(--color-border);
  border-radius: var(--radius-pill);
  background: rgba(7, 7, 8, 0.72);
  color: var(--color-text-faint);
  font-size: 8px;
  letter-spacing: 0.12em;
}
.exercise-card__id {
  left: 14px;
}
.exercise-card__preview {
  right: 14px;
  color: var(--color-text);
}
.exercise-card__content {
  position: relative;
  min-height: 172px;
  padding: 24px;
}
.exercise-card__labels {
  display: flex;
  align-items: center;
  gap: 9px;
  min-width: 0;
  color: var(--color-text-faint);
  font-size: 10px;
  font-weight: 600;
  letter-spacing: 0.06em;
  text-transform: uppercase;
}
.exercise-card__labels span {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.exercise-card__labels i {
  width: 3px;
  height: 3px;
  flex: 0 0 auto;
  border-radius: 50%;
  background: var(--color-text-faint);
}
h2 {
  display: -webkit-box;
  min-height: 2.5em;
  margin: 22px 38px 8px 0;
  overflow: hidden;
  font-size: 20px;
  font-weight: 520;
  line-height: 1.25;
  letter-spacing: -0.025em;
  -webkit-box-orient: vertical;
  -webkit-line-clamp: 2;
}
p {
  margin: 0;
  overflow: hidden;
  color: var(--color-text-muted);
  font-size: 12px;
  line-height: 1.5;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.exercise-card__arrow {
  position: absolute;
  right: 24px;
  top: 66px;
  color: var(--color-text-faint);
  font-size: 20px;
  transition:
    color var(--motion-fast),
    transform var(--motion-fast);
}
.exercise-card:hover .exercise-card__arrow {
  color: var(--color-text);
  transform: translate(2px, -2px);
}
.exercise-card--compact .exercise-card__media {
  aspect-ratio: 1.7;
}
.exercise-card--compact .exercise-card__content {
  min-height: 126px;
  padding: 18px;
}
.exercise-card--compact h2 {
  min-height: 2.5em;
  margin: 15px 28px 0 0;
  font-size: 16px;
}
.exercise-card--compact p {
  display: none;
}
.exercise-card--compact .exercise-card__arrow {
  top: 52px;
  right: 18px;
}
@media (max-width: 767px) {
  .exercise-card__content {
    min-height: 158px;
    padding: 21px;
  }
  h2 {
    font-size: 19px;
  }
  .exercise-card__media img {
    width: 70%;
    height: 70%;
  }
  .exercise-card--compact {
    display: grid;
    grid-template-columns: 128px 1fr;
  }
  .exercise-card--compact .exercise-card__media {
    aspect-ratio: auto;
    border-right: 1px solid var(--color-border);
    border-bottom: 0;
  }
}
</style>
