import taxonomy from '@/data/taxonomy.json'
import type { ExerciseIndexItem, Locale } from '@/types/exercise'

export type PageToken = number | 'ellipsis-left' | 'ellipsis-right'

export function normalizeSearch(value: string) {
  return value.trim().toLocaleLowerCase().normalize('NFC')
}

export function localizedName(item: ExerciseIndexItem, locale: Locale) {
  return locale === 'zh-CN' ? item.name.zh || item.name.en : item.name.en || item.name.zh
}

export function matchRank(name: string, query: string): 0 | 1 | 2 | 3 {
  const normalizedName = normalizeSearch(name)
  const normalizedQuery = normalizeSearch(query)
  if (!normalizedQuery) return 3
  if (normalizedName === normalizedQuery) return 0
  if (normalizedName.startsWith(normalizedQuery)) return 1
  if (normalizedName.includes(normalizedQuery)) return 2
  return 3
}

export function filterAndSortExercises(
  items: ExerciseIndexItem[],
  filters: { query: string; bodyPart: string | null; equipment: string | null },
  locale: Locale,
) {
  const query = normalizeSearch(filters.query)
  const bodyRanks = new Map(taxonomy.bodyOrder.map((value, index) => [value, index]))

  return items
    .filter(
      (item) =>
        (!filters.bodyPart || item.bodyPart === filters.bodyPart) &&
        (!filters.equipment || item.equipment === filters.equipment),
    )
    .map((item) => ({
      item,
      rank: query ? Math.min(matchRank(item.name.en, query), matchRank(item.name.zh, query)) : 3,
    }))
    .filter(({ rank }) => !query || rank < 3)
    .sort((a, b) => {
      if (query && a.rank !== b.rank) return a.rank - b.rank
      if (!query) {
        const bodyDifference =
          (bodyRanks.get(a.item.bodyPart) ?? Number.MAX_SAFE_INTEGER) -
          (bodyRanks.get(b.item.bodyPart) ?? Number.MAX_SAFE_INTEGER)
        if (bodyDifference) return bodyDifference
      }
      return (
        localizedName(a.item, locale).localeCompare(localizedName(b.item, locale), locale) ||
        a.item.id.localeCompare(b.item.id)
      )
    })
    .map(({ item }) => item)
}

export function getRelatedExercises(
  current: ExerciseIndexItem,
  all: ExerciseIndexItem[],
  locale: Locale,
) {
  const candidates = all
    .filter((item) => item.id !== current.id && item.bodyPart === current.bodyPart)
    .sort(
      (a, b) =>
        localizedName(a, locale).localeCompare(localizedName(b, locale), locale) ||
        a.id.localeCompare(b.id),
    )
  const sameEquipment = candidates.filter((item) => item.equipment === current.equipment)
  const otherEquipment = candidates.filter((item) => item.equipment !== current.equipment)
  return [...sameEquipment, ...otherEquipment].slice(0, 4)
}

export function getPageTokens(current: number, total: number): PageToken[] {
  if (total <= 7) return Array.from({ length: total }, (_, index) => index + 1)
  const pages = new Set([1, total, current - 1, current, current + 1])
  const sorted = [...pages].filter((page) => page >= 1 && page <= total).sort((a, b) => a - b)
  const tokens: PageToken[] = []

  sorted.forEach((page, index) => {
    const previous = sorted[index - 1]
    if (previous && page - previous > 1) {
      tokens.push(previous === 1 ? 'ellipsis-left' : 'ellipsis-right')
    }
    tokens.push(page)
  })
  return tokens
}

export function formatNumber(value: number, locale: Locale) {
  return new Intl.NumberFormat(locale).format(value)
}
