import { readFile, writeFile } from 'node:fs/promises'
import { resolve } from 'node:path'

const root = resolve(import.meta.dirname, '..')
const sourcePath = resolve(root, '..', 'exercises-dataset', 'data', 'exercises.json')
const outputPath = resolve(root, 'src', 'data', 'exercise-names.zh.json')
const curatedPath = resolve(root, 'src', 'data', 'exercise-names.curated.zh.json')
const source = JSON.parse(await readFile(sourcePath, 'utf8'))
const curated = JSON.parse(await readFile(curatedPath, 'utf8'))

const glossary = new Map(
  Object.entries({
    'upper body ergometer': '上肢功率车',
    'elliptical machine': '椭圆机',
    'stationary bike': '动感单车',
    'stepmill machine': '登阶机',
    'skierg machine': '滑雪机',
    'leverage machine': '固定器械',
    'resistance band': '阻力带',
    'olympic barbell': '奥林匹克杠铃',
    'stability ball': '健身球',
    'medicine ball': '药球',
    'wheel roller': '健腹轮',
    'ez barbell': '曲杆杠铃',
    'trap bar': '六角杠铃',
    'body weight': '自重',
    bodyweight: '自重',
    'good morning': '早安式',
    'sissy squat': '西斯深蹲',
    'bench press': '卧推',
    'chest press': '胸推',
    'shoulder press': '肩推',
    'overhead press': '过头推举',
    'military press': '军式推举',
    'french press': '法式臂屈伸',
    'skull crusher': '仰卧臂屈伸',
    skullcrusher: '仰卧臂屈伸',
    'lat pulldown': '高位下拉',
    'push-up': '俯卧撑',
    'push up': '俯卧撑',
    'pull-up': '引体向上',
    'pull up': '引体向上',
    'sit-up': '仰卧起坐',
    'sit up': '仰卧起坐',
    'calf raise': '提踵',
    'lateral raise': '侧平举',
    'front raise': '前平举',
    'rear delt': '三角肌后束',
    'biceps curl': '二头弯举',
    'bicep curl': '二头弯举',
    'triceps extension': '三头伸展',
    'tricep extension': '三头伸展',
    'leg extension': '腿屈伸',
    'leg curl': '腿弯举',
    'hip thrust': '臀推',
    'hip bridge': '臀桥',
    'face pull': '面拉',
    'upright row': '直立划船',
    'bent-over row': '俯身划船',
    'bent over row': '俯身划船',
    'romanian deadlift': '罗马尼亚硬拉',
    'sumo deadlift': '相扑硬拉',
    'goblet squat': '高脚杯深蹲',
    'split squat': '分腿深蹲',
    'hack squat': '哈克深蹲',
    'pistol squat': '手枪深蹲',
    'bulgarian split squat': '保加利亚分腿深蹲',
    'preacher curl': '牧师凳弯举',
    'hammer curl': '锤式弯举',
    'concentration curl': '集中弯举',
    'wrist curl': '腕弯举',
    'flutter kicks': '仰卧交替踢腿',
    'muscle up': '双力臂',
    'v-up': 'V 字卷腹',
    'v up': 'V 字卷腹',
    'v-sit': 'V 字坐',
    'v sit': 'V 字坐',
    'y-raise': 'Y 字抬举',
    't-raise': 'T 字抬举',
    'w-press': 'W 字推举',
    't-bar': 'T 形杆',
    'v-bar': 'V 形杆',
    'ez bar': '曲杆杠铃',
    'ez-bar': '曲杆杠铃',
    'pro lat bar': '专业高位下拉杆',
    'sz-bar': '曲杆',
    'step up': '登阶',
    'step-up': '登阶',
    dumbbell: '哑铃',
    dumbbells: '哑铃',
    barbell: '杠铃',
    kettlebell: '壶铃',
    cable: '绳索',
    band: '弹力带',
    smith: '史密斯机',
    lever: '固定器械',
    weighted: '负重',
    assisted: '辅助',
    sled: '雪橇',
    roller: '泡沫轴',
    rope: '战绳',
    tire: '轮胎',
    bosu: 'BOSU 球',
    hammer: '锤式',
    landmine: '地雷架',
    burpee: '波比跳',
    arnold: '阿诺德',
    zottman: '佐特曼',
    zercher: '泽奇',
    pallof: '帕洛夫',
    pendlay: '彭德雷',
    jefferson: '杰斐逊',
    gironda: '吉隆达',
    cossack: '哥萨克',
    svend: '斯文德',
    hack: '哈克',
    plyo: '爆发式',
    janda: '詹达式',
    thibaudeau: '蒂博多',
    row_shoulder: '肩部划船',
    'otis up': '奥蒂斯卷腹',
    jm: '杰姆式',
    deadlift: '硬拉',
    squat: '深蹲',
    lunge: '弓步',
    row: '划船',
    pulldown: '下拉',
    pullover: '过顶拉',
    press: '推举',
    curl: '弯举',
    extension: '伸展',
    raise: '抬举',
    fly: '飞鸟',
    crunch: '卷腹',
    plank: '平板支撑',
    bridge: '臀桥',
    dip: '臂屈伸',
    shrug: '耸肩',
    stretch: '拉伸',
    carry: '行走',
    kickback: '后踢',
    pushdown: '下压',
    hyperextension: '背伸',
    adduction: '内收',
    abduction: '外展',
    pronation: '旋前',
    supination: '旋后',
    flexion: '屈曲',
  }).sort(([left], [right]) => right.length - left.length),
)

const prefixGlossary = new Map(
  Object.entries({
    'upper body ergometer': '上肢功率车',
    'elliptical machine': '椭圆机',
    'stationary bike': '动感单车',
    'stepmill machine': '登阶机',
    'skierg machine': '滑雪机',
    'olympic barbell': '奥林匹克杠铃',
    'resistance band': '阻力带',
    'stability ball': '健身球',
    'medicine ball': '药球',
    'wheel roller': '健腹轮',
    'smith machine': '史密斯机',
    'sled machine': '雪橇机',
    'ez barbell': '曲杆杠铃',
    'ez-barbell': '曲杆杠铃',
    'ez bar': '曲杆杠铃',
    'ez-bar': '曲杆杠铃',
    'trap bar': '六角杠铃',
    bodyweight: '自重',
    'body weight': '自重',
    dumbbells: '哑铃',
    dumbbell: '哑铃',
    barbell: '杠铃',
    kettlebell: '壶铃',
    cable: '绳索',
    band: '弹力带',
    smith: '史密斯机',
    lever: '固定器械',
    weighted: '负重',
    assisted: '辅助',
    roller: '泡沫轴',
    rope: '战绳',
    sled: '雪橇',
    tire: '轮胎',
    bosu: 'BOSU 球',
    hammer: '锤式',
  }).sort(([left], [right]) => right.length - left.length),
)

function escapeRegExp(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

function applyGlossary(name) {
  let value = name.toLowerCase().replaceAll('в°', '°')
  for (const [english, chinese] of glossary) {
    value = value.replace(new RegExp(`\\b${escapeRegExp(english)}\\b`, 'gi'), chinese)
  }
  return value.replace(/\s+/g, ' ').trim()
}

function prepareName(name) {
  const normalized = name.toLowerCase().replaceAll('в°', '°')
  for (const [english, chinese] of prefixGlossary) {
    if (normalized === english || normalized.startsWith(`${english} `)) {
      return {
        prefix: chinese,
        prepared: normalized.slice(english.length).trim(),
      }
    }
  }
  return { prefix: '', prepared: normalized }
}

function cleanTranslation(value) {
  return applyGlossary(
    value
      .replace(
        /^(?:这个|这项|这种)?\s*(?:健身房|健身|道馆)(?:的)?(?:动作|锻炼|练习)?(?:叫做|称为|被称为)[：:]\s*/,
        '',
      )
      .replace(/[。.]\s*$/, '')
      .replace(/\bv\.\s*(\d+)\b/gi, '第 $1 版')
      .replace(/\bv\s*(\d+)\b/gi, '第 $1 版'),
  )
}

async function getToken() {
  const response = await fetch('https://edge.microsoft.com/translate/auth')
  if (!response.ok) throw new Error(`Translator auth failed: ${response.status}`)
  return response.text()
}

async function translateBatch(items, token) {
  const response = await fetch(
    'https://api-edge.cognitive.microsofttranslator.com/translate?api-version=3.0&from=en&to=zh-Hans',
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json; charset=utf-8',
      },
      body: JSON.stringify(items.map(({ prepared }) => ({ Text: prepared }))),
    },
  )
  if (!response.ok) throw new Error(`Translator request failed: ${response.status}`)
  const payload = await response.json()
  return payload.map((item) => item.translations?.[0]?.text?.trim() ?? '')
}

const missing = source
  .filter((exercise) => !curated[exercise.id])
  .map((exercise) => {
    const preparedName = prepareName(exercise.name)
    return {
      id: exercise.id,
      english: exercise.name,
      prefix: preparedName.prefix,
      prepared: `This gym exercise is called: ${preparedName.prepared}`,
    }
  })
const generated = {}
let token = await getToken()

for (let index = 0; index < missing.length; index += 80) {
  const batch = missing.slice(index, index + 80)
  let translations
  try {
    translations = await translateBatch(batch, token)
  } catch {
    token = await getToken()
    translations = await translateBatch(batch, token)
  }
  translations.forEach((translation, offset) => {
    if (!translation) throw new Error(`Empty translation for ${batch[offset].id}`)
    generated[batch[offset].id] = `${batch[offset].prefix} ${cleanTranslation(translation)}`.trim()
  })
  console.log(`Translated ${Math.min(index + batch.length, missing.length)} / ${missing.length}`)
}

const complete = Object.fromEntries(
  source.map((exercise) => [exercise.id, curated[exercise.id] ?? generated[exercise.id]]),
)
const invalid = source.filter((exercise) => {
  const translated = complete[exercise.id]
  return !translated || translated.trim().toLowerCase() === exercise.name.trim().toLowerCase()
})

if (invalid.length) {
  throw new Error(`Untranslated exercise names: ${invalid.map(({ id }) => id).join(', ')}`)
}

await writeFile(outputPath, `${JSON.stringify(complete, null, 2)}\n`, 'utf8')
console.log(`Wrote ${Object.keys(complete).length} Chinese exercise names.`)
