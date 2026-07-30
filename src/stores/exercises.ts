import { computed, ref, shallowRef } from 'vue'
import { defineStore } from 'pinia'
import { useAssetUrl } from '@/composables/useAssetUrl'
import { useAppStore } from '@/stores/app'
import type {
  CatalogStatus,
  DetailShardPayload,
  ExerciseDetail,
  ExerciseIndexItem,
  ExerciseIndexMeta,
  ExerciseIndexPayload,
  Locale,
} from '@/types/exercise'

let indexRequest: Promise<ExerciseIndexPayload> | null = null
const detailRequests = new Map<string, Promise<ExerciseDetail[]>>()

async function fetchJson<T>(path: string): Promise<T> {
  const response = await fetch(useAssetUrl(path))
  if (!response.ok) throw new Error(`Request failed with ${response.status}: ${path}`)
  return response.json() as Promise<T>
}

export const useExercisesStore = defineStore('exercises', () => {
  const app = useAppStore()
  const status = ref<CatalogStatus>('idle')
  const error = ref('')
  const meta = shallowRef<ExerciseIndexMeta | null>(null)
  const index = shallowRef<ExerciseIndexItem[]>([])
  const detailShards = shallowRef<Record<string, ExerciseDetail[]>>({})

  const all = computed(() => index.value)
  const equipment = computed(() => meta.value?.equipment ?? [])
  const bodyPartOptions = computed(() => meta.value?.bodyParts ?? [])

  async function loadIndex(force = false) {
    if (status.value === 'success' && !force) return
    if (force) indexRequest = null
    status.value = 'loading'
    error.value = ''

    try {
      indexRequest ??= fetchJson<ExerciseIndexPayload>('/data/exercises-index.json')
      const payload = await indexRequest
      if (payload.meta.version !== 2 || payload.meta.total !== payload.items.length) {
        throw new Error('The exercise index failed its runtime integrity check')
      }
      meta.value = payload.meta
      index.value = payload.items
      status.value = 'success'
    } catch (reason) {
      indexRequest = null
      status.value = 'error'
      error.value = reason instanceof Error ? reason.message : String(reason)
      throw reason
    }
  }

  function byId(id: string) {
    return index.value.find((exercise) => exercise.id === id)
  }

  async function loadShard(shard: string, force = false) {
    if (detailShards.value[shard] && !force) return detailShards.value[shard]
    if (force) detailRequests.delete(shard)

    let request = detailRequests.get(shard)
    if (!request) {
      request = fetchJson<DetailShardPayload>(`/data/details/${shard}.json`).then((payload) => {
        if (payload.shard !== shard) throw new Error(`Unexpected detail shard: ${payload.shard}`)
        detailShards.value = { ...detailShards.value, [shard]: payload.items }
        return payload.items
      })
      detailRequests.set(shard, request)
    }

    try {
      return await request
    } catch (reason) {
      detailRequests.delete(shard)
      throw reason
    }
  }

  async function loadById(id: string, force = false) {
    await loadIndex()
    const item = byId(id)
    if (!item) return null
    const details = await loadShard(item.shard, force)
    return details.find((detail) => detail.id === id) ?? null
  }

  function name(exercise: ExerciseIndexItem, locale: Locale = app.locale) {
    return locale === 'zh-CN'
      ? exercise.name.zh || exercise.name.en
      : exercise.name.en || exercise.name.zh
  }

  function secondaryName(exercise: ExerciseIndexItem, locale: Locale = app.locale) {
    return locale === 'zh-CN'
      ? exercise.name.en || exercise.name.zh
      : exercise.name.zh !== exercise.name.en
        ? exercise.name.zh
        : ''
  }

  function steps(detail: ExerciseDetail, locale: Locale = app.locale) {
    const key = locale === 'zh-CN' ? 'zh' : 'en'
    return detail.instructionSteps[key]?.length
      ? detail.instructionSteps[key]
      : detail.instructionSteps.en
  }

  return {
    status,
    error,
    meta,
    index,
    all,
    equipment,
    bodyPartOptions,
    loadIndex,
    loadShard,
    loadById,
    byId,
    name,
    secondaryName,
    steps,
  }
})
