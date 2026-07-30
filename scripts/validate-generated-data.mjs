import { readFile, stat } from 'node:fs/promises'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { gzipSync } from 'node:zlib'

const projectRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const publicRoot = resolve(projectRoot, 'public')
const indexPath = resolve(publicRoot, 'data', 'exercises-index.json')
const suspiciousEncodingPattern = /�|в°|Ã|Â|â|ð/

async function assertFile(path, label) {
  const info = await stat(path).catch(() => null)
  if (!info?.isFile()) throw new Error(`${label} is missing: ${path}`)
}

const indexSource = await readFile(indexPath, 'utf8')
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
  if (!item.bodyPart || !item.equipment || !item.shard) {
    throw new Error(`Exercise ${item.id} has incomplete index fields`)
  }
  bodyCounts.set(item.bodyPart, (bodyCounts.get(item.bodyPart) ?? 0) + 1)
  equipmentCounts.set(item.equipment, (equipmentCounts.get(item.equipment) ?? 0) + 1)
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
    },
    null,
    2,
  ),
)
