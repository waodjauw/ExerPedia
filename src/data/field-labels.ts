import taxonomy from '@/data/taxonomy.json'
import type { Locale } from '@/types/exercise'

export const bodyParts = taxonomy.bodyOrder
export const bodyPartSet = new Set(bodyParts)
export const equipmentLabels = taxonomy.equipmentZh

const muscleZh: Record<string, string> = {
  pectorals: '胸大肌',
  lats: '背阔肌',
  'upper back': '上背部',
  delts: '三角肌',
  biceps: '肱二头肌',
  triceps: '肱三头肌',
  abs: '腹肌',
  glutes: '臀肌',
  quads: '股四头肌',
  hamstrings: '腘绳肌',
  'hip flexors': '髋屈肌',
  'lower back': '下背部',
  forearms: '前臂',
  traps: '斜方肌',
  calves: '小腿肌群',
}

export function titleCase(value: string) {
  return value.replace(/\b\w/g, (letter) => letter.toUpperCase())
}

export function fieldLabel(value: string, locale: Locale) {
  if (locale === 'en') return titleCase(value)
  const translated =
    taxonomy.bodyZh[value as keyof typeof taxonomy.bodyZh] ??
    taxonomy.equipmentZh[value as keyof typeof taxonomy.equipmentZh] ??
    muscleZh[value]
  return translated ?? value
}
