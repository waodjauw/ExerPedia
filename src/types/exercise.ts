export type Locale = 'zh-CN' | 'en'
export type CatalogStatus = 'idle' | 'loading' | 'success' | 'error'

export interface LocalizedName {
  en: string
  zh: string
}

export interface CountOption {
  value: string
  count: number
}

export interface ExerciseIndexMeta {
  version: 2
  generatedAt: string
  total: number
  bodyParts: CountOption[]
  equipment: CountOption[]
}

export interface ExerciseIndexItem {
  id: string
  name: LocalizedName
  bodyPart: string
  equipment: string
  target: string
  image: string
  gif: string
  shard: string
}

export interface ExerciseIndexPayload {
  meta: ExerciseIndexMeta
  items: ExerciseIndexItem[]
}

export interface ExerciseDetail {
  id: string
  instructions: Record<'zh' | 'en', string>
  instructionSteps: Record<'zh' | 'en', string[]>
  muscleGroup: string
  secondaryMuscles: string[]
  target: string
  gif: string
  attribution: string
}

export interface DetailShardPayload {
  shard: string
  items: ExerciseDetail[]
}

export interface ExploreSnapshot {
  q: string
  body: string | null
  equipment: string | null
  page: number
  visibleCount: number
  scrollY: number
  locale: Locale
  timestamp: number
}
