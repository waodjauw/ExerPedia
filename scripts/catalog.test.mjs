import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { dirname, resolve } from 'node:path'
import test from 'node:test'
import { fileURLToPath } from 'node:url'

const projectRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const payload = JSON.parse(
  await readFile(resolve(projectRoot, 'public', 'data', 'exercises-index.json'), 'utf8'),
)
const duplicateReviews = JSON.parse(
  await readFile(
    resolve(projectRoot, 'src', 'data', 'exercise-name-duplicates.reviewed.json'),
    'utf8',
  ),
)

function normalize(value) {
  return value.trim().toLowerCase().normalize('NFC')
}

function matchRank(name, query) {
  const normalizedName = normalize(name)
  const normalizedQuery = normalize(query)
  if (!normalizedQuery) return 3
  if (normalizedName === normalizedQuery) return 0
  if (normalizedName.startsWith(normalizedQuery)) return 1
  if (normalizedName.includes(normalizedQuery)) return 2
  return 3
}

function pageTokens(current, total) {
  if (total <= 7) return Array.from({ length: total }, (_, index) => index + 1)
  const pages = new Set([1, total, current - 1, current, current + 1])
  const sorted = [...pages].filter((page) => page >= 1 && page <= total).sort((a, b) => a - b)
  const tokens = []
  sorted.forEach((page, index) => {
    const previous = sorted[index - 1]
    if (previous && page - previous > 1) {
      tokens.push(previous === 1 ? 'ellipsis-left' : 'ellipsis-right')
    }
    tokens.push(page)
  })
  return tokens
}

test('generated catalog exposes the complete V2 data contract', () => {
  assert.equal(payload.meta.total, 1324)
  assert.equal(payload.items.length, 1324)
  assert.equal(payload.meta.bodyParts.length, 10)
  assert.equal(payload.meta.equipment.length, 28)
})

test('every exercise exposes a real Chinese name instead of an English fallback', () => {
  assert.ok(
    payload.items.every(
      (item) =>
        /[\u3400-\u9fff]/.test(item.name.zh) &&
        item.name.zh.trim().toLowerCase() !== item.name.en.trim().toLowerCase(),
    ),
  )
})

test('Chinese names reject known machine-translation regressions', () => {
  const rejected =
    /球球|拉拉|推推|带带|卧卧|娘娘腔|拉拉笼|双杠杠杆|不可能的|划列|叛逆划船|单臂抽筋|保持清醒|海盗晚餐|这个体操动作叫做|挂起身|干净地俯冲/
  assert.ok(payload.items.every((item) => !rejected.test(item.name.zh)))
  assert.ok(
    payload.items
      .filter((item) => /bosu ball/i.test(item.name.en))
      .every((item) => item.name.zh.includes('BOSU 球')),
  )
  assert.ok(
    payload.items
      .filter((item) => /sissy squat/i.test(item.name.en))
      .every((item) => item.name.zh.includes('西斯深蹲')),
  )
})

test('known Chinese name corrections are preserved', () => {
  const expected = {
    '0186': '绳索仰卧肱三头肌伸展（第二版）',
    '0528': '壶铃双臂借力推举',
    '0721': '侧向手腕牵拉',
    1307: 'BOSU 球俯卧撑',
    1328: '哑铃俯卧后三角肌划船',
    1418: '抱膝至胸',
    1430: '双杠架胸部臂屈伸',
    1451: '固定器械坐姿臂屈伸',
    1489: '西斯深蹲',
    1599: '拉伸带辅助站姿腘绳肌与小腿拉伸',
    1705: 'BOSU 球深蹲',
    3289: '高难度双杠臂屈伸',
  }
  const namesById = new Map(payload.items.map((item) => [item.id, item.name.zh]))
  for (const [id, name] of Object.entries(expected)) assert.equal(namesById.get(id), name)
})

test('every duplicate Chinese name is explicitly reviewed', () => {
  const idsByName = new Map()
  for (const item of payload.items) {
    const ids = idsByName.get(item.name.zh) ?? []
    ids.push(item.id)
    idsByName.set(item.name.zh, ids)
  }
  const actual = [...idsByName.entries()]
    .filter(([, ids]) => ids.length > 1)
    .map(([name, ids]) => [name, [...ids].sort()])
    .sort(([left], [right]) => left.localeCompare(right, 'zh-CN'))
  const reviewed = duplicateReviews.confirmed
    .map(({ name, ids }) => [name, [...ids].sort()])
    .sort(([left], [right]) => left.localeCompare(right, 'zh-CN'))
  assert.deepEqual(actual, reviewed)
  for (const review of duplicateReviews.resolved) {
    const names = review.ids.map((id) => payload.items.find((item) => item.id === id)?.name.zh)
    assert.deepEqual(names, review.names)
    assert.equal(new Set(names).size, names.length)
  }
})

test('search ranking is exact, prefix, contains, then no match', () => {
  assert.equal(matchRank('barbell bench press', 'barbell bench press'), 0)
  assert.equal(matchRank('barbell bench press', 'barbell'), 1)
  assert.equal(matchRank('barbell bench press', 'bench'), 2)
  assert.equal(matchRank('barbell bench press', 'squat'), 3)
})

test('Chinese exercise names participate in search', () => {
  const result = payload.items.find((item) => matchRank(item.name.zh, '杠铃卧推') === 0)
  assert.equal(result?.id, '0025')
})

test('combined body, equipment, and keyword filters intersect', () => {
  const results = payload.items.filter(
    (item) =>
      item.bodyPart === 'chest' &&
      item.equipment === 'dumbbell' &&
      Math.min(matchRank(item.name.en, 'press'), matchRank(item.name.zh, 'press')) < 3,
  )
  assert.ok(results.length > 0)
  assert.ok(results.every((item) => item.bodyPart === 'chest' && item.equipment === 'dumbbell'))
})

test('pagination tokens retain first, last, neighbors, and ellipses', () => {
  assert.deepEqual(pageTokens(20, 56), [1, 'ellipsis-left', 19, 20, 21, 'ellipsis-right', 56])
})

test('related candidates exclude current and prefer matching equipment', () => {
  const current = payload.items.find((item) => item.id === '0025')
  assert.ok(current)
  const candidates = payload.items
    .filter((item) => item.id !== current.id && item.bodyPart === current.bodyPart)
    .sort((a, b) => a.name.en.localeCompare(b.name.en) || a.id.localeCompare(b.id))
  const related = [
    ...candidates.filter((item) => item.equipment === current.equipment),
    ...candidates.filter((item) => item.equipment !== current.equipment),
  ].slice(0, 4)
  assert.equal(related.length, 4)
  assert.ok(related.every((item) => item.id !== current.id && item.bodyPart === current.bodyPart))
  assert.equal(related[0].equipment, current.equipment)
})
