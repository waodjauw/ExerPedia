import { readFile, stat } from 'node:fs/promises'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { gzipSync } from 'node:zlib'

const projectRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const publicRoot = resolve(projectRoot, 'public')
const indexPath = resolve(publicRoot, 'data', 'exercises-index.json')
const curatedNamesPath = resolve(projectRoot, 'src', 'data', 'exercise-names.curated.zh.json')
const duplicateReviewsPath = resolve(
  projectRoot,
  'src',
  'data',
  'exercise-name-duplicates.reviewed.json',
)
const suspiciousEncodingPattern = /�|в°|Ã|Â|â|ð/
const rejectedNamePattern =
  /球球|拉拉|推推|带带|卧卧|娘娘腔|拉拉笼|双杠杠杆|不可能的|划列|叛逆划船|单臂抽筋|保持清醒|海盗晚餐|这个体操动作叫做|挂起身|干净地俯冲/

async function assertFile(path, label) {
  const info = await stat(path).catch(() => null)
  if (!info?.isFile()) throw new Error(`${label} is missing: ${path}`)
}

const [indexSource, curatedNames, duplicateReviews] = await Promise.all([
  readFile(indexPath, 'utf8'),
  readFile(curatedNamesPath, 'utf8').then(JSON.parse),
  readFile(duplicateReviewsPath, 'utf8').then(JSON.parse),
])
if (suspiciousEncodingPattern.test(indexSource)) {
  throw new Error('Exercise index contains suspicious encoding artifacts')
}

const payload = JSON.parse(indexSource)
if (payload.meta.version !== 2) throw new Error('Exercise index version must be 2')
if (payload.meta.total !== payload.items.length) {
  throw new Error(`Index total mismatch: ${payload.meta.total} / ${payload.items.length}`)
}

const ids = new Set()
const bodyCounts = new Map()
const equipmentCounts = new Map()
const detailsById = new Map()
const namesById = new Map()
const duplicateNames = new Map()

for (const item of payload.items) {
  if (!item.id || ids.has(item.id)) throw new Error(`Invalid or duplicate ID: ${item.id}`)
  ids.add(item.id)
  if (!item.name?.en || !item.name?.zh) throw new Error(`Exercise ${item.id} has no bilingual name`)
  if (
    item.name.en.trim().toLowerCase() === item.name.zh.trim().toLowerCase() ||
    !/[\u3400-\u9fff]/.test(item.name.zh)
  ) {
    throw new Error(`Exercise ${item.id} has an untranslated Chinese name`)
  }
  if (rejectedNamePattern.test(item.name.zh)) {
    throw new Error(`Exercise ${item.id} has a rejected Chinese name pattern: ${item.name.zh}`)
  }
  if (/bosu ball/i.test(item.name.en) && !item.name.zh.includes('BOSU 球')) {
    throw new Error(`Exercise ${item.id} does not use the standard BOSU 球 term`)
  }
  if (/sissy squat/i.test(item.name.en) && !item.name.zh.includes('西斯深蹲')) {
    throw new Error(`Exercise ${item.id} does not use the standard 西斯深蹲 term`)
  }
  if (!item.bodyPart || !item.equipment || !item.shard) {
    throw new Error(`Exercise ${item.id} has incomplete index fields`)
  }
  namesById.set(item.id, item.name.zh)
  const sameNameIds = duplicateNames.get(item.name.zh) ?? []
  sameNameIds.push(item.id)
  duplicateNames.set(item.name.zh, sameNameIds)
  bodyCounts.set(item.bodyPart, (bodyCounts.get(item.bodyPart) ?? 0) + 1)
  equipmentCounts.set(item.equipment, (equipmentCounts.get(item.equipment) ?? 0) + 1)
}

for (const [id, expectedName] of Object.entries(curatedNames)) {
  if (namesById.get(id) !== expectedName) {
    throw new Error(`Curated Chinese name was not preserved for ${id}: ${namesById.get(id)}`)
  }
}

function idsKey(ids) {
  return [...ids].sort().join(',')
}

const confirmedDuplicates = new Map(
  duplicateReviews.confirmed.map((review) => [idsKey(review.ids), review]),
)
const actualDuplicates = [...duplicateNames.entries()].filter(
  ([, idsForName]) => idsForName.length > 1,
)

for (const [name, idsForName] of actualDuplicates) {
  const review = confirmedDuplicates.get(idsKey(idsForName))
  if (!review || review.name !== name || !review.reason?.trim()) {
    throw new Error(`Unreviewed duplicate Chinese name: ${name} (${idsForName.join(', ')})`)
  }
}
for (const review of duplicateReviews.confirmed) {
  const actualIds = duplicateNames.get(review.name) ?? []
  if (idsKey(actualIds) !== idsKey(review.ids)) {
    throw new Error(`Stale duplicate-name review: ${review.name}`)
  }
}
for (const review of duplicateReviews.resolved) {
  const actualNames = review.ids.map((id) => namesById.get(id))
  if (
    actualNames.some((name, index) => name !== review.names[index]) ||
    new Set(actualNames).size !== actualNames.length ||
    !review.reason?.trim()
  ) {
    throw new Error(`Resolved duplicate-name review regressed: ${review.ids.join(', ')}`)
  }
}

const shardNames = [...new Set(payload.items.map((item) => item.shard))]
for (const shard of shardNames) {
  const shardPath = resolve(publicRoot, 'data', 'details', `${shard}.json`)
  const shardSource = await readFile(shardPath, 'utf8')
  if (suspiciousEncodingPattern.test(shardSource)) {
    throw new Error(`Detail shard ${shard} contains suspicious encoding artifacts`)
  }
  const detailPayload = JSON.parse(shardSource)
  if (detailPayload.shard !== shard)
    throw new Error(`Unexpected shard name: ${detailPayload.shard}`)
  for (const detail of detailPayload.items) {
    if (detailsById.has(detail.id)) throw new Error(`Duplicate detail ID: ${detail.id}`)
    if (!detail.instructionSteps?.en?.length || !detail.instructionSteps?.zh?.length) {
      throw new Error(`Exercise ${detail.id} has incomplete bilingual steps`)
    }
    detailsById.set(detail.id, detail)
  }
}

if (detailsById.size !== payload.items.length) {
  throw new Error(`Detail count mismatch: ${detailsById.size} / ${payload.items.length}`)
}

const mediaChecks = payload.items.flatMap((item) => {
  const detail = detailsById.get(item.id)
  if (!detail) throw new Error(`Exercise ${item.id} cannot locate detail data`)
  return [
    assertFile(resolve(publicRoot, item.image.replace(/^\//, '')), `Exercise ${item.id} image`),
    assertFile(resolve(publicRoot, detail.gif.replace(/^\//, '')), `Exercise ${item.id} GIF`),
  ]
})
await Promise.all(mediaChecks)

for (const option of payload.meta.bodyParts) {
  if (option.count !== bodyCounts.get(option.value)) {
    throw new Error(`Body-part count mismatch: ${option.value}`)
  }
}
for (const option of payload.meta.equipment) {
  if (option.count !== equipmentCounts.get(option.value)) {
    throw new Error(`Equipment count mismatch: ${option.value}`)
  }
}

const sled = payload.items.find((item) => item.id === '0739')
if (sled?.name.en !== 'sled 45° leg press') {
  throw new Error('Known angle-character regression detected for exercise 0739')
}

const indexGzip = gzipSync(indexSource).byteLength
const shardReports = await Promise.all(
  shardNames.map(async (shard) => {
    const source = await readFile(resolve(publicRoot, 'data', 'details', `${shard}.json`))
    return { shard, bytes: source.byteLength, gzip: gzipSync(source).byteLength }
  }),
)

console.log(
  JSON.stringify(
    {
      total: payload.meta.total,
      bodyParts: payload.meta.bodyParts.length,
      equipment: payload.meta.equipment.length,
      index: { bytes: Buffer.byteLength(indexSource), gzip: indexGzip },
      detailShards: shardReports,
      mediaFiles: mediaChecks.length,
      reviewedDuplicateGroups: actualDuplicates.length,
    },
    null,
    2,
  ),
)
