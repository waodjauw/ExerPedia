<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { storeToRefs } from 'pinia'
import { useDebounceFn, useMediaQuery } from '@vueuse/core'
import { onBeforeRouteLeave, useRoute, useRouter } from 'vue-router'
import { useI18n } from 'vue-i18n'
import EquipmentBottomSheet from '@/components/explore/EquipmentBottomSheet.vue'
import EquipmentRail from '@/components/explore/EquipmentRail.vue'
import ExerciseCard from '@/components/explore/ExerciseCard.vue'
import ExercisePagination from '@/components/explore/ExercisePagination.vue'
import { bodyParts, fieldLabel } from '@/data/field-labels'
import { useAppStore } from '@/stores/app'
import { DESKTOP_PAGE_SIZE, MOBILE_BATCH_SIZE, useExploreStore } from '@/stores/explore'
import { useExercisesStore } from '@/stores/exercises'
import { filterAndSortExercises, formatNumber } from '@/utils/catalog'

const { t } = useI18n()
const route = useRoute()
const router = useRouter()
const app = useAppStore()
const explore = useExploreStore()
const exercises = useExercisesStore()
const { locale } = storeToRefs(app)
const { query, selectedBodyPart, selectedEquipment, page, visibleCount } = storeToRefs(explore)
const { status, meta, equipment, all } = storeToRefs(exercises)
const isMobile = useMediaQuery('(max-width: 767px)')
const searchInput = ref(query.value)
const equipmentSheetOpen = ref(false)
const exploreView = ref<HTMLElement | null>(null)
const resultsStart = ref<HTMLElement | null>(null)
const loadSentinel = ref<HTMLElement | null>(null)
const isAppending = ref(false)
const appendError = ref(false)
const routeHydrating = ref(false)
const routeWriting = ref(false)
const restoringScroll = ref(explore.canRestore(route.fullPath))
let intersectionObserver: IntersectionObserver | undefined
let restoreFrame: number | undefined
let autoLoadDeferred = false

const filtered = computed(() =>
  filterAndSortExercises(
    all.value,
    {
      query: query.value,
      bodyPart: selectedBodyPart.value,
      equipment: selectedEquipment.value,
    },
    locale.value,
  ),
)
const totalPages = computed(() => Math.max(1, Math.ceil(filtered.value.length / DESKTOP_PAGE_SIZE)))
const visibleExercises = computed(() => {
  if (isMobile.value) return filtered.value.slice(0, visibleCount.value)
  const start = (page.value - 1) * DESKTOP_PAGE_SIZE
  return filtered.value.slice(start, start + DESKTOP_PAGE_SIZE)
})
const hasFilters = computed(
  () =>
    Boolean(query.value.trim()) ||
    Boolean(selectedBodyPart.value) ||
    Boolean(selectedEquipment.value),
)
const resultSummary = computed(() =>
  t('explore.resultAnnouncement', {
    count: formatNumber(filtered.value.length, locale.value),
    total: formatNumber(meta.value?.total ?? 0, locale.value),
  }),
)
const pageSummary = computed(() => {
  if (isMobile.value) {
    return t('explore.mobileShown', {
      count: formatNumber(visibleExercises.value.length, locale.value),
      total: formatNumber(filtered.value.length, locale.value),
    })
  }
  return t('explore.pageSummary', {
    page: page.value,
    pages: totalPages.value,
    count: visibleExercises.value.length,
  })
})

const commitSearch = useDebounceFn((value: string) => explore.setQuery(value), 200)

function routeValue(value: unknown) {
  return typeof value === 'string' ? value : Array.isArray(value) ? String(value[0] ?? '') : ''
}

function canonicalQuery() {
  const next: Record<string, string> = {}
  const normalizedQuery = query.value.trim()
  if (normalizedQuery) next.q = normalizedQuery
  if (selectedBodyPart.value) next.body = selectedBodyPart.value
  if (selectedEquipment.value) next.equipment = selectedEquipment.value
  if (!isMobile.value && page.value > 1) next.page = String(page.value)
  return next
}

function queriesMatch(left: Record<string, string>, right: typeof route.query) {
  const rightNormalized = Object.fromEntries(
    Object.entries(right)
      .map(([key, value]) => [key, routeValue(value)])
      .filter(([, value]) => value),
  )
  return JSON.stringify(left) === JSON.stringify(rightNormalized)
}

async function writeRoute() {
  if (routeHydrating.value || routeWriting.value || route.name !== 'explore') return
  const next = canonicalQuery()
  if (queriesMatch(next, route.query)) return
  routeWriting.value = true
  try {
    await router.replace({ name: 'explore', query: next })
  } finally {
    routeWriting.value = false
  }
}

async function hydrateFromRoute() {
  if (status.value !== 'success' || routeWriting.value || route.name !== 'explore') return
  routeHydrating.value = true
  const q = routeValue(route.query.q).trim()
  const requestedBody = routeValue(route.query.body)
  const requestedEquipment = routeValue(route.query.equipment)
  const body = bodyParts.includes(requestedBody) ? requestedBody : null
  const equipmentValues = new Set(equipment.value.map((option) => option.value))
  const selectedEquipmentValue = equipmentValues.has(requestedEquipment) ? requestedEquipment : null
  const matchingCount = filterAndSortExercises(
    all.value,
    { query: q, bodyPart: body, equipment: selectedEquipmentValue },
    locale.value,
  ).length
  const maxPage = Math.max(1, Math.ceil(matchingCount / DESKTOP_PAGE_SIZE))
  const requestedPage = Number.parseInt(routeValue(route.query.page), 10)
  const safePage = isMobile.value
    ? 1
    : Math.min(maxPage, Number.isFinite(requestedPage) && requestedPage > 0 ? requestedPage : 1)

  explore.hydrate({ q, body, equipment: selectedEquipmentValue, page: safePage })
  searchInput.value = q
  await nextTick()
  routeHydrating.value = false
  await writeRoute()
}

function setBodyPart(value: string | null) {
  explore.setBodyPart(value)
  scrollToResults()
}

function setEquipment(value: string | null) {
  explore.setEquipment(value)
  scrollToResults()
}

function clearCondition(type: 'query' | 'body' | 'equipment') {
  if (type === 'query') {
    searchInput.value = ''
    explore.clearSearch()
  } else if (type === 'body') {
    explore.clearBodyPart()
  } else {
    explore.clearEquipment()
  }
  scrollToResults()
}

function clearAll() {
  searchInput.value = ''
  explore.clearFilters()
  scrollToResults()
}

function onSearchKeydown(event: KeyboardEvent) {
  if (event.key !== 'Escape' || !searchInput.value) return
  event.preventDefault()
  searchInput.value = ''
  explore.clearSearch()
}

function scrollToResults() {
  if (!resultsStart.value) return
  requestAnimationFrame(() => {
    const top = resultsStart.value!.getBoundingClientRect().top + window.scrollY - 104
    window.scrollTo({ top: Math.max(0, top), behavior: 'smooth' })
  })
}

async function selectPage(nextPage: number) {
  page.value = Math.min(totalPages.value, Math.max(1, nextPage))
  await nextTick()
  scrollToResults()
}

async function appendMore() {
  if (
    !isMobile.value ||
    isAppending.value ||
    visibleCount.value >= filtered.value.length ||
    appendError.value
  ) {
    return
  }
  isAppending.value = true
  try {
    await new Promise((resolve) => setTimeout(resolve, 120))
    visibleCount.value = Math.min(visibleCount.value + MOBILE_BATCH_SIZE, filtered.value.length)
  } catch {
    appendError.value = true
  } finally {
    isAppending.value = false
  }
}

function retryAppend() {
  appendError.value = false
  void appendMore()
}

function observeSentinel() {
  intersectionObserver?.disconnect()
  if (!loadSentinel.value || restoringScroll.value || autoLoadDeferred) return
  intersectionObserver = new IntersectionObserver(
    ([entry]) => {
      if (entry?.isIntersecting) void appendMore()
    },
    { rootMargin: '600px 0px' },
  )
  intersectionObserver.observe(loadSentinel.value)
}

function removeAutoLoadResumeListeners() {
  window.removeEventListener('wheel', resumeAutoLoad)
  window.removeEventListener('touchmove', resumeAutoLoad)
  window.removeEventListener('keydown', resumeAutoLoadFromKeyboard)
}

function resumeAutoLoad() {
  if (!autoLoadDeferred) return
  autoLoadDeferred = false
  removeAutoLoadResumeListeners()
  observeSentinel()
}

function resumeAutoLoadFromKeyboard(event: KeyboardEvent) {
  if (!['ArrowDown', 'End', 'PageDown', ' '].includes(event.key)) return
  resumeAutoLoad()
}

function deferAutoLoadUntilUserScroll() {
  autoLoadDeferred = true
  window.addEventListener('wheel', resumeAutoLoad, { passive: true })
  window.addEventListener('touchmove', resumeAutoLoad, { passive: true })
  window.addEventListener('keydown', resumeAutoLoadFromKeyboard)
}

function saveExploreState() {
  explore.saveSnapshot(route.fullPath, locale.value)
}

function nextAnimationFrame() {
  return new Promise<void>((resolve) => {
    restoreFrame = requestAnimationFrame(() => resolve())
  })
}

function maxScrollTop() {
  const scrollingElement = document.scrollingElement
  if (!scrollingElement) return 0
  return Math.max(0, scrollingElement.scrollHeight - scrollingElement.clientHeight)
}

async function waitForPageTransition() {
  await nextAnimationFrame()
  const animations = exploreView.value?.getAnimations() ?? []
  await Promise.allSettled(animations.map((animation) => animation.finished))
}

async function restoreScroll() {
  if (!explore.canRestore(route.fullPath)) {
    restoringScroll.value = false
    return
  }
  const savedScrollY = explore.scrollY
  await nextTick()
  await waitForPageTransition()
  await document.fonts?.ready
  await nextTick()
  await nextAnimationFrame()
  if (!explore.canRestore(route.fullPath)) {
    restoringScroll.value = false
    return
  }

  const target = Math.min(savedScrollY, maxScrollTop())
  const scrollingElement = document.scrollingElement as HTMLElement | null
  const previousScrollBehavior = scrollingElement?.style.scrollBehavior ?? ''
  if (scrollingElement) scrollingElement.style.scrollBehavior = 'auto'
  try {
    window.scrollTo({ top: target, behavior: 'auto' })
    await nextAnimationFrame()
    if (Math.abs(window.scrollY - target) > 2) {
      window.scrollTo({ top: target, behavior: 'auto' })
      await nextAnimationFrame()
    }
  } finally {
    if (scrollingElement) scrollingElement.style.scrollBehavior = previousScrollBehavior
  }
  explore.finishRestore()
  restoringScroll.value = false
  deferAutoLoadUntilUserScroll()
}

watch(searchInput, (value) => commitSearch(value))
watch(query, (value) => {
  if (value !== searchInput.value) searchInput.value = value
})
watch(
  [query, selectedBodyPart, selectedEquipment, page, isMobile],
  () => {
    if (!routeHydrating.value) void writeRoute()
  },
  { flush: 'post' },
)
watch(
  () => route.query,
  () => {
    if (!routeWriting.value) void hydrateFromRoute()
  },
)
watch(totalPages, (total) => {
  if (!isMobile.value && page.value > total) page.value = total
})
watch([filtered, isMobile], async () => {
  appendError.value = false
  await nextTick()
  if (!restoringScroll.value && !autoLoadDeferred) observeSentinel()
})

onBeforeRouteLeave((to) => {
  if (to.name === 'exercise-detail') saveExploreState()
})

onMounted(async () => {
  try {
    if (explore.restorePending && !explore.canRestore(route.fullPath)) {
      explore.cancelRestore()
      restoringScroll.value = false
    }
    await exercises.loadIndex()
    await hydrateFromRoute()
    await nextTick()
    const restoringCurrentRoute = explore.canRestore(route.fullPath)
    await restoreScroll()
    if (!restoringCurrentRoute) observeSentinel()
  } catch {
    // The store exposes the translated retry state.
  }
})

onBeforeUnmount(() => {
  intersectionObserver?.disconnect()
  removeAutoLoadResumeListeners()
  if (restoreFrame !== undefined) cancelAnimationFrame(restoreFrame)
})
</script>

<template>
  <div
    ref="exploreView"
    class="explore-view"
    :class="{ 'explore-view--restoring': restoringScroll }"
    :aria-busy="restoringScroll"
  >
    <header class="explore-hero">
      <div class="container explore-hero__inner">
        <div>
          <p class="eyebrow">{{ t('explore.eyebrow') }}</p>
          <h1>{{ t('explore.title') }}</h1>
        </div>
        <p>{{ t('explore.intro') }}</p>
        <div class="explore-hero__count" aria-live="polite">
          <strong>{{ formatNumber(filtered.length, locale) }}</strong
          ><span>/ {{ formatNumber(meta?.total ?? 0, locale) }}</span>
        </div>
      </div>
    </header>

    <section class="explore-content container" aria-labelledby="explore-tools-title">
      <h2 id="explore-tools-title" class="sr-only">{{ t('explore.filterLabel') }}</h2>

      <div class="explore-toolbar">
        <label class="search-field">
          <span class="sr-only">{{ t('explore.searchLabel') }}</span>
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <circle cx="11" cy="11" r="6.5" />
            <path d="m16 16 5 5" />
          </svg>
          <input
            v-model="searchInput"
            type="search"
            :disabled="status !== 'success'"
            :placeholder="
              t('explore.searchPlaceholder', {
                count: formatNumber(meta?.total ?? 0, locale),
              })
            "
            autocomplete="off"
            @keydown="onSearchKeydown"
          />
          <button
            v-if="searchInput"
            type="button"
            :aria-label="t('common.clearSearch')"
            @click="clearCondition('query')"
          >
            ×
          </button>
        </label>
      </div>

      <div class="filter-section">
        <div class="filter-section__label">{{ t('explore.bodyFilter') }}</div>
        <div class="body-filter" role="group" :aria-label="t('explore.bodyFilter')">
          <button
            type="button"
            :class="{ active: !selectedBodyPart }"
            :aria-pressed="!selectedBodyPart"
            @click="setBodyPart(null)"
          >
            {{ t('common.all') }}
          </button>
          <button
            v-for="value in bodyParts"
            :key="value"
            type="button"
            :class="{ active: selectedBodyPart === value }"
            :aria-pressed="selectedBodyPart === value"
            @click="setBodyPart(value)"
          >
            {{ fieldLabel(value, locale) }}
          </button>
        </div>
      </div>

      <div class="filter-section">
        <div class="filter-section__label">{{ t('explore.equipmentFilter') }}</div>
        <EquipmentRail
          v-if="!isMobile"
          :options="equipment"
          :selected="selectedEquipment"
          @select="setEquipment"
        />
        <div v-else class="mobile-equipment">
          <button
            type="button"
            :aria-label="t('explore.selectEquipment')"
            @click="equipmentSheetOpen = true"
          >
            <span>{{ t('explore.equipmentFilter') }}</span>
            <strong>{{
              selectedEquipment
                ? fieldLabel(selectedEquipment, locale)
                : t('explore.selectEquipment')
            }}</strong>
            <span aria-hidden="true">›</span>
          </button>
          <button
            v-if="selectedEquipment"
            class="mobile-equipment__clear"
            type="button"
            :aria-label="
              t('explore.removeEquipment', {
                value: fieldLabel(selectedEquipment, locale),
              })
            "
            @click="clearCondition('equipment')"
          >
            ×
          </button>
        </div>
      </div>

      <div class="active-filters" :class="{ 'active-filters--empty': !hasFilters }">
        <div v-if="hasFilters" class="active-filters__chips">
          <button
            v-if="selectedBodyPart"
            type="button"
            :aria-label="t('explore.removeBody', { value: fieldLabel(selectedBodyPart, locale) })"
            @click="clearCondition('body')"
          >
            {{ fieldLabel(selectedBodyPart, locale) }} <span aria-hidden="true">×</span>
          </button>
          <button
            v-if="selectedEquipment"
            type="button"
            :aria-label="
              t('explore.removeEquipment', {
                value: fieldLabel(selectedEquipment, locale),
              })
            "
            @click="clearCondition('equipment')"
          >
            {{ fieldLabel(selectedEquipment, locale) }} <span aria-hidden="true">×</span>
          </button>
          <button
            v-if="query"
            type="button"
            :aria-label="t('explore.removeQuery', { value: query })"
            @click="clearCondition('query')"
          >
            {{ query }} <span aria-hidden="true">×</span>
          </button>
        </div>
        <button v-if="hasFilters" class="active-filters__clear" type="button" @click="clearAll">
          {{ t('explore.clearAll') }}
        </button>
      </div>

      <div ref="resultsStart" class="results-heading" aria-live="polite">
        <p>{{ resultSummary }}</p>
        <span>{{ pageSummary }}</span>
      </div>

      <div
        v-if="status === 'loading' || status === 'idle'"
        class="catalog-skeleton"
        aria-hidden="true"
      >
        <div v-for="index in 6" :key="index"></div>
      </div>

      <div v-else-if="status === 'error'" class="catalog-state" role="alert">
        <div class="catalog-state__mark" aria-hidden="true">!</div>
        <h2>{{ t('explore.loadFailed') }}</h2>
        <p>{{ t('explore.loadFailedText') }}</p>
        <button class="button button--ghost" type="button" @click="exercises.loadIndex(true)">
          {{ t('explore.retry') }}
        </button>
      </div>

      <template v-else>
        <div v-if="visibleExercises.length" class="exercise-grid">
          <ExerciseCard
            v-for="exercise in visibleExercises"
            :key="exercise.id"
            :exercise="exercise"
            @open="saveExploreState"
          />
        </div>
        <div v-else class="catalog-state" role="status">
          <div class="catalog-state__mark" aria-hidden="true">Ø</div>
          <h2>{{ t('explore.emptyTitle') }}</h2>
          <p>{{ t('explore.emptyText') }}</p>
          <button class="button button--ghost" type="button" @click="clearAll">
            {{ t('explore.clearAll') }}
          </button>
        </div>

        <ExercisePagination
          v-if="!isMobile && filtered.length"
          :current="page"
          :total="totalPages"
          @select="selectPage"
        />

        <div
          v-if="isMobile && filtered.length"
          ref="loadSentinel"
          class="mobile-load"
          aria-live="polite"
        >
          <template v-if="appendError">
            <p>{{ t('explore.loadMoreFailed') }}</p>
            <button type="button" @click="retryAppend">{{ t('explore.retry') }}</button>
          </template>
          <template v-else-if="visibleCount >= filtered.length">
            <p>{{ t('explore.allLoaded') }}</p>
          </template>
          <template v-else-if="isAppending">
            <p>{{ t('explore.loadingMore') }} <span aria-hidden="true">•••</span></p>
          </template>
        </div>
      </template>
    </section>

    <EquipmentBottomSheet
      :open="equipmentSheetOpen"
      :options="equipment"
      :selected="selectedEquipment"
      :total="meta?.total ?? 0"
      @close="equipmentSheetOpen = false"
      @select="setEquipment"
    />
  </div>
</template>

<style scoped lang="scss">
.sr-only {
  position: absolute;
  width: 1px;
  height: 1px;
  padding: 0;
  margin: -1px;
  overflow: hidden;
  clip: rect(0, 0, 0, 0);
  white-space: nowrap;
  border: 0;
}
.explore-view {
  min-height: 100vh;
  padding-bottom: 140px;
  background: linear-gradient(180deg, var(--color-bg-secondary), var(--color-bg) 50%);
}
.explore-view--restoring {
  visibility: hidden;
}
.explore-hero {
  padding: 176px 0 72px;
  border-bottom: 1px solid var(--color-border);
}
.explore-hero__inner {
  display: grid;
  grid-template-columns: 1fr minmax(280px, 410px) auto;
  align-items: end;
  gap: 64px;
}
.explore-hero h1 {
  margin: 0;
  font-size: clamp(58px, 6vw, 82px);
  font-weight: 520;
  line-height: 0.98;
  letter-spacing: -0.065em;
}
.explore-hero__inner > p {
  margin: 0 0 6px;
  color: var(--color-text-muted);
  font-size: 16px;
  line-height: 1.75;
}
.explore-hero__count {
  display: flex;
  align-items: baseline;
  gap: 5px;
  margin-bottom: -7px;
  white-space: nowrap;
}
.explore-hero__count strong {
  font-size: 48px;
  font-weight: 300;
  letter-spacing: -0.05em;
}
.explore-hero__count span {
  color: var(--color-text-faint);
  font-size: 12px;
}
.explore-content {
  padding-top: 48px;
}
.search-field {
  min-height: 56px;
  display: flex;
  align-items: center;
  gap: 14px;
  padding: 0 18px;
  border: 1px solid var(--color-border);
  border-radius: 12px;
  background: var(--color-surface);
}
.search-field:focus-within {
  border-color: var(--color-border-strong);
  box-shadow: var(--shadow-focus);
}
.search-field svg {
  width: 21px;
  flex: 0 0 auto;
  fill: none;
  stroke: var(--color-text-muted);
  stroke-width: 1.5;
}
.search-field input {
  width: 100%;
  min-width: 0;
  border: 0;
  outline: 0;
  background: transparent;
  color: var(--color-text);
}
.search-field input::placeholder {
  color: var(--color-text-faint);
}
.search-field button {
  width: 40px;
  height: 40px;
  flex: 0 0 auto;
  border: 0;
  border-radius: 50%;
  background: transparent;
  color: var(--color-text-muted);
  font-size: 23px;
}
.filter-section {
  padding-top: 24px;
}
.filter-section__label {
  margin-bottom: 10px;
  color: var(--color-text-faint);
  font-size: 9px;
  font-weight: 700;
  letter-spacing: 0.16em;
  text-transform: uppercase;
}
.body-filter {
  display: flex;
  gap: 8px;
  overflow-x: auto;
  scrollbar-width: none;
}
.body-filter::-webkit-scrollbar {
  display: none;
}
.body-filter button,
.active-filters__chips button {
  min-width: max-content;
  min-height: 40px;
  padding: 0 16px;
  border: 1px solid var(--color-border);
  border-radius: var(--radius-pill);
  background: transparent;
  color: var(--color-text-muted);
  font-size: 12px;
}
.body-filter button:hover,
.active-filters__chips button:hover {
  border-color: var(--color-border-strong);
  color: var(--color-text);
}
.body-filter button.active {
  border-color: var(--color-text);
  background: var(--color-text);
  color: var(--color-bg);
  font-weight: 700;
}
.active-filters {
  min-height: 66px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
  padding-top: 14px;
}
.active-filters__chips {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}
.active-filters__clear {
  min-height: 44px;
  flex: 0 0 auto;
  border: 0;
  background: transparent;
  color: var(--color-text-muted);
  font-size: 12px;
}
.results-heading {
  min-height: 64px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 20px;
  border-top: 1px solid var(--color-border);
  color: var(--color-text-muted);
  font-size: 12px;
}
.results-heading p,
.results-heading span {
  margin: 0;
}
.exercise-grid,
.catalog-skeleton {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 20px;
}
.catalog-skeleton > div {
  min-height: 430px;
  border: 1px solid var(--color-border);
  border-radius: 18px;
  background: linear-gradient(
    105deg,
    rgba(255, 255, 255, 0.025) 25%,
    rgba(255, 255, 255, 0.07) 38%,
    rgba(255, 255, 255, 0.025) 55%
  );
  background-size: 200% 100%;
  animation: shimmer 1.3s linear infinite;
}
.catalog-state {
  min-height: 420px;
  display: grid;
  place-items: center;
  align-content: center;
  padding: 32px;
  border: 1px solid var(--color-border);
  border-radius: var(--radius-lg);
  background: var(--color-glass);
  text-align: center;
}
.catalog-state__mark {
  margin-bottom: 16px;
  color: var(--color-text-faint);
  font-size: 68px;
  font-weight: 200;
}
.catalog-state h2 {
  margin: 0;
  font-size: 28px;
}
.catalog-state p {
  max-width: 480px;
  margin: 14px 0 26px;
  color: var(--color-text-muted);
}
.mobile-equipment {
  position: relative;
}
.mobile-equipment > button:first-child {
  width: 100%;
  min-height: 52px;
  display: grid;
  grid-template-columns: 1fr auto 24px;
  align-items: center;
  gap: 12px;
  padding: 0 16px;
  border: 1px solid var(--color-border);
  border-radius: 12px;
  background: var(--color-surface);
  color: var(--color-text);
  text-align: left;
}
.mobile-equipment > button:first-child strong {
  color: var(--color-text-muted);
  font-size: 12px;
}
.mobile-equipment__clear {
  position: absolute;
  right: 42px;
  top: 4px;
  width: 44px;
  height: 44px;
  border: 0;
  background: transparent;
  color: var(--color-text-muted);
  font-size: 22px;
}
.mobile-load {
  min-height: 100px;
  display: grid;
  place-items: center;
  color: var(--color-text-faint);
  font-size: 12px;
}
.mobile-load button {
  min-height: 44px;
  border: 0;
  background: transparent;
  color: var(--color-text);
  text-decoration: underline;
}
@keyframes shimmer {
  to {
    background-position-x: -200%;
  }
}
@media (min-width: 1500px) {
  .exercise-grid,
  .catalog-skeleton {
    grid-template-columns: repeat(4, minmax(0, 1fr));
  }
}
@media (max-width: 1000px) {
  .explore-hero__inner {
    grid-template-columns: 1fr auto;
    gap: 32px;
  }
  .explore-hero__inner > p {
    grid-row: 2;
    max-width: 500px;
  }
  .explore-hero__count {
    grid-column: 2;
    grid-row: 1 / span 2;
  }
  .exercise-grid,
  .catalog-skeleton {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}
@media (max-width: 767px) {
  .explore-view {
    padding-bottom: 90px;
  }
  .explore-hero {
    padding: 128px 0 48px;
  }
  .explore-hero__inner {
    grid-template-columns: 1fr auto;
    gap: 18px;
  }
  .explore-hero h1 {
    font-size: clamp(42px, 13vw, 58px);
  }
  .explore-hero__inner > p {
    display: none;
  }
  .explore-hero__count {
    grid-column: 2;
    grid-row: 1;
  }
  .explore-hero__count strong {
    font-size: 24px;
  }
  .explore-content {
    padding-top: 28px;
  }
  .body-filter {
    margin-inline: -16px;
    padding-inline: 16px;
  }
  .active-filters {
    align-items: flex-start;
  }
  .results-heading {
    align-items: flex-start;
    padding: 14px 0;
    line-height: 1.5;
  }
  .exercise-grid,
  .catalog-skeleton {
    grid-template-columns: 1fr;
    gap: 12px;
  }
}
</style>
