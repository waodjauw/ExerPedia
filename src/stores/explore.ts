import { defineStore } from 'pinia'
import { ref } from 'vue'
import type { ExploreSnapshot, Locale } from '@/types/exercise'

export const DESKTOP_PAGE_SIZE = 24
export const MOBILE_BATCH_SIZE = 12

export const useExploreStore = defineStore('explore', () => {
  const query = ref('')
  const selectedBodyPart = ref<string | null>(null)
  const selectedEquipment = ref<string | null>(null)
  const page = ref(1)
  const visibleCount = ref(MOBILE_BATCH_SIZE)
  const scrollY = ref(0)
  const returnLocation = ref('/explore')
  const restorePending = ref(false)

  function resetBrowsePosition() {
    page.value = 1
    visibleCount.value = MOBILE_BATCH_SIZE
    scrollY.value = 0
  }

  function setQuery(value: string) {
    if (query.value === value) return
    query.value = value
    resetBrowsePosition()
  }

  function setBodyPart(value: string | null) {
    if (selectedBodyPart.value === value) return
    selectedBodyPart.value = value
    resetBrowsePosition()
  }

  function setEquipment(value: string | null) {
    if (selectedEquipment.value === value) return
    selectedEquipment.value = value
    resetBrowsePosition()
  }

  function clearSearch() {
    setQuery('')
  }

  function clearBodyPart() {
    setBodyPart(null)
  }

  function clearEquipment() {
    setEquipment(null)
  }

  function clearFilters() {
    query.value = ''
    selectedBodyPart.value = null
    selectedEquipment.value = null
    resetBrowsePosition()
  }

  function hydrate(filters: {
    q: string
    body: string | null
    equipment: string | null
    page: number
  }) {
    const filtersChanged =
      query.value !== filters.q ||
      selectedBodyPart.value !== filters.body ||
      selectedEquipment.value !== filters.equipment
    query.value = filters.q
    selectedBodyPart.value = filters.body
    selectedEquipment.value = filters.equipment
    page.value = filters.page
    if (filtersChanged && !restorePending.value) {
      visibleCount.value = MOBILE_BATCH_SIZE
      scrollY.value = 0
    }
  }

  function saveSnapshot(path: string, locale: Locale): ExploreSnapshot {
    returnLocation.value = path
    scrollY.value = window.scrollY
    restorePending.value = true
    return {
      q: query.value,
      body: selectedBodyPart.value,
      equipment: selectedEquipment.value,
      page: page.value,
      visibleCount: visibleCount.value,
      scrollY: scrollY.value,
      locale,
      timestamp: Date.now(),
    }
  }

  function finishRestore() {
    restorePending.value = false
  }

  function canRestore(path: string) {
    return restorePending.value && returnLocation.value === path
  }

  function cancelRestore() {
    restorePending.value = false
    scrollY.value = 0
  }

  return {
    query,
    selectedBodyPart,
    selectedEquipment,
    page,
    visibleCount,
    scrollY,
    returnLocation,
    restorePending,
    setQuery,
    setBodyPart,
    setEquipment,
    clearSearch,
    clearBodyPart,
    clearEquipment,
    clearFilters,
    hydrate,
    saveSnapshot,
    finishRestore,
    canRestore,
    cancelRestore,
  }
})
