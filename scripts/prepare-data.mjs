import { copyFile, mkdir, readFile, stat, writeFile } from 'node:fs/promises'
import { basename, dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const projectRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const sourceRoot = resolve(projectRoot, '..', 'exercises-dataset')
const sourceDataPath = resolve(sourceRoot, 'data', 'exercises.json')
const taxonomyPath = resolve(projectRoot, 'src', 'data', 'taxonomy.json')
const chineseNamesPath = resolve(projectRoot, 'src', 'data', 'exercise-names.zh.json')
const publicRoot = resolve(projectRoot, 'public')
const indexPath = resolve(publicRoot, 'data', 'exercises-index.json')
const detailRoot = resolve(publicRoot, 'data', 'details')
const imageRoot = resolve(publicRoot, 'assets', 'exercises', 'images')
const gifRoot = resolve(publicRoot, 'assets', 'exercises', 'gifs')

const mojibakeReplacements = new Map([['в°', '°']])
const suspiciousEncodingPattern = /�|в°|Ã|Â|â|ð/

function normalizeImportedText(value) {
  let normalized = value.normalize('NFC')
  for (const [incorrect, correct] of mojibakeReplacements) {
    normalized = normalized.replaceAll(incorrect, correct)
  }
  return normalized
}

function shardName(bodyPart) {
  return bodyPart.replaceAll(' ', '-')
}

function assertText(value, label) {
  if (typeof value !== 'string' || !value.trim()) throw new Error(`${label} is missing`)
}

async function assertFile(path, label) {
  const info = await stat(path).catch(() => null)
  if (!info?.isFile()) throw new Error(`${label} is missing: ${path}`)
}

async function copyInBatches(tasks, size = 32) {
  for (let index = 0; index < tasks.length; index += size) {
    await Promise.all(tasks.slice(index, index + size).map((task) => task()))
  }
}

const [records, taxonomy, chineseNames] = await Promise.all([
  readFile(sourceDataPath, 'utf8').then(JSON.parse),
  readFile(taxonomyPath, 'utf8').then(JSON.parse),
  readFile(chineseNamesPath, 'utf8').then(JSON.parse),
])

if (!Array.isArray(records) || !records.length) throw new Error('Source exercise data is empty')
if (Object.keys(chineseNames).length !== records.length) {
  throw new Error(
    `Chinese name count mismatch: ${Object.keys(chineseNames).length} / ${records.length}`,
  )
}

const validBodyParts = new Set(taxonomy.bodyOrder)
const translatedEquipment = new Set(Object.keys(taxonomy.equipmentZh))
const ids = new Set()
const bodyCounts = new Map(taxonomy.bodyOrder.map((value) => [value, 0]))
const equipmentCounts = new Map()
const detailsByShard = new Map(taxonomy.bodyOrder.map((value) => [shardName(value), []]))
const indexItems = []
const copyTasks = []

await mkdir(resolve(publicRoot, 'data'), { recursive: true })
await mkdir(detailRoot, { recursive: true })
await mkdir(imageRoot, { recursive: true })
await mkdir(gifRoot, { recursive: true })

for (const sourceRecord of records) {
  const id = String(sourceRecord.id ?? '')
  assertText(id, 'Exercise ID')
  if (ids.has(id)) throw new Error(`Duplicate exercise ID: ${id}`)
  ids.add(id)

  const englishName = normalizeImportedText(String(sourceRecord.name ?? ''))
  const chineseName = normalizeImportedText(String(chineseNames[id] ?? ''))
  const bodyPart = String(sourceRecord.body_part ?? '')
  const equipment = String(sourceRecord.equipment ?? '')
  const target = String(sourceRecord.target ?? '')
  const englishSteps = sourceRecord.instruction_steps?.en
  const chineseSteps = sourceRecord.instruction_steps?.zh

  assertText(englishName, `Exercise ${id} English name`)
  assertText(chineseName, `Exercise ${id} Chinese name`)
  if (
    chineseName.toLowerCase() === englishName.toLowerCase() ||
    !/[\u3400-\u9fff]/.test(chineseName)
  ) {
    throw new Error(`Exercise ${id} Chinese name is untranslated: ${chineseName}`)
  }
  assertText(sourceRecord.instructions?.en, `Exercise ${id} English instructions`)
  assertText(sourceRecord.instructions?.zh, `Exercise ${id} Chinese instructions`)
  if (!Array.isArray(englishSteps) || !englishSteps.length) {
    throw new Error(`Exercise ${id} English steps are missing`)
  }
  if (!Array.isArray(chineseSteps) || !chineseSteps.length) {
    throw new Error(`Exercise ${id} Chinese steps are missing`)
  }
  if (!validBodyParts.has(bodyPart)) throw new Error(`Unknown body part for ${id}: ${bodyPart}`)
  if (!translatedEquipment.has(equipment)) {
    throw new Error(`Unknown or untranslated equipment for ${id}: ${equipment}`)
  }
  assertText(target, `Exercise ${id} target`)

  const imageName = basename(String(sourceRecord.image ?? ''))
  const gifName = basename(String(sourceRecord.gif_url ?? ''))
  const sourceImage = resolve(sourceRoot, 'images', imageName)
  const sourceGif = resolve(sourceRoot, 'videos', gifName)
  await Promise.all([
    assertFile(sourceImage, `Exercise ${id} image`),
    assertFile(sourceGif, `Exercise ${id} GIF`),
  ])

  const image = `/assets/exercises/images/${imageName}`
  const gif = `/assets/exercises/gifs/${gifName}`
  const shard = shardName(bodyPart)
  bodyCounts.set(bodyPart, (bodyCounts.get(bodyPart) ?? 0) + 1)
  equipmentCounts.set(equipment, (equipmentCounts.get(equipment) ?? 0) + 1)

  indexItems.push({
    id,
    name: { en: englishName, zh: chineseName },
    bodyPart,
    equipment,
    target,
    image,
    gif,
    shard,
  })

  detailsByShard.get(shard)?.push({
    id,
    instructions: {
      en: normalizeImportedText(sourceRecord.instructions.en),
      zh: normalizeImportedText(sourceRecord.instructions.zh),
    },
    instructionSteps: {
      en: englishSteps.map((step) => normalizeImportedText(String(step))),
      zh: chineseSteps.map((step) => normalizeImportedText(String(step))),
    },
    muscleGroup: String(sourceRecord.muscle_group ?? ''),
    secondaryMuscles: Array.isArray(sourceRecord.secondary_muscles)
      ? sourceRecord.secondary_muscles.map(String)
      : [],
    target,
    gif,
    attribution: String(sourceRecord.attribution ?? ''),
  })

  copyTasks.push(
    () => copyFile(sourceImage, resolve(imageRoot, imageName)),
    () => copyFile(sourceGif, resolve(gifRoot, gifName)),
  )
}

const equipment = [...equipmentCounts.entries()]
  .sort(([a], [b]) => a.localeCompare(b, 'en'))
  .map(([value, count]) => ({ value, count }))
const bodyParts = taxonomy.bodyOrder.map((value) => ({
  value,
  count: bodyCounts.get(value) ?? 0,
}))
const latestCreatedAt = records
  .map((record) => Date.parse(record.created_at))
  .filter(Number.isFinite)
  .sort((a, b) => b - a)[0]

const payload = {
  meta: {
    version: 2,
    generatedAt: new Date(latestCreatedAt ?? 0).toISOString(),
    total: indexItems.length,
    bodyParts,
    equipment,
  },
  items: indexItems,
}

if (payload.meta.total !== records.length) {
  throw new Error(`Index count mismatch: ${payload.meta.total} / ${records.length}`)
}
if (equipment.length !== translatedEquipment.size) {
  throw new Error(
    `Equipment translation mismatch: data has ${equipment.length}, translations have ${translatedEquipment.size}`,
  )
}

const serializedIndex = JSON.stringify(payload)
if (suspiciousEncodingPattern.test(serializedIndex)) {
  throw new Error('Generated V2 index contains suspicious encoding artifacts')
}

for (const [shard, details] of detailsByShard) {
  const serialized = JSON.stringify({ shard, items: details })
  if (suspiciousEncodingPattern.test(serialized)) {
    throw new Error(`Generated detail shard ${shard} contains suspicious encoding artifacts`)
  }
  await writeFile(resolve(detailRoot, `${shard}.json`), `${serialized}\n`, 'utf8')
}

const detailCount = [...detailsByShard.values()].reduce((sum, items) => sum + items.length, 0)
if (detailCount !== indexItems.length) {
  throw new Error(`Detail count mismatch: ${detailCount} / ${indexItems.length}`)
}

await writeFile(indexPath, `${serializedIndex}\n`, 'utf8')
await copyInBatches(copyTasks)

console.log(
  `Prepared V2: ${indexItems.length} exercises, ${bodyParts.length} body parts, ` +
    `${equipment.length} equipment types, ${detailsByShard.size} detail shards and ` +
    `${copyTasks.length} media files.`,
)
