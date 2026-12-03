import { Buffer } from 'node:buffer'
import { existsSync } from 'node:fs'
import { appendFile, mkdir, readFile } from 'node:fs/promises'
import { join } from 'node:path'
import process from 'node:process'
import { THINKING_DIR } from './thinking-data'

const HELP = `
在当天（或指定日期）的碎碎念文件里追加一段。

  pnpm thinking:add "今天风很大"
  pnpm thinking:add "看完只想说一句：值。" --url https://movie.douban.com/subject/1292052/
  pnpm thinking:add --url https://www.bilibili.com/video/BV1xx411c7mD

参数
  --url, --link <链接>   独占一行的引用卡，可重复，一段碎碎念可以挂多张
  --date <YYYY-MM-DD>   写到哪一天，默认今天（东八区）
  --time <HH:mm>        段首时刻，默认现在；不写也能用，页面就不显示时分
`.trim()

const argv = process.argv.slice(2)

if (argv.includes('-h') || argv.includes('--help')) {
  console.info(HELP)
  process.exit(0)
}

const urls: string[] = []
const words: string[] = []
let date = ''
let time = ''

for (let index = 0; index < argv.length; index += 1) {
  const arg = argv[index]
  if (arg === '--url' || arg === '--link')
    urls.push((argv[++index] ?? '').trim())
  else if (arg === '--date')
    date = (argv[++index] ?? '').trim()
  else if (arg === '--time')
    time = (argv[++index] ?? '').trim()
  else
    words.push(arg)
}

/** 东八区没有夏令时，固定偏移换算最省事 */
function shanghai(now = new Date()) {
  const iso = new Date(now.getTime() + 8 * 60 * 60 * 1000).toISOString()
  return { date: iso.slice(0, 10), time: iso.slice(11, 16) }
}

async function readStdin() {
  if (process.stdin.isTTY)
    return ''
  const chunks: Buffer[] = []
  for await (const chunk of process.stdin)
    chunks.push(Buffer.from(chunk))
  return Buffer.concat(chunks).toString('utf8').trim()
}

async function main() {
  const now = shanghai()
  const day = date || now.date
  const clock = time || now.time
  const text = (words.join(' ') || await readStdin()).trim()
  const links = urls.filter(url => /^https?:\/\//.test(url))

  if (!text && !links.length) {
    console.error('什么都没有：给一段正文，或者至少给一个 --url')
    process.exit(1)
  }

  if (urls.length !== links.length) {
    const bad = urls.filter(url => !/^https?:\/\//.test(url))
    console.error(`链接不像链接：${bad.join('、')}`)
    process.exit(1)
  }

  if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) {
    console.error(`日期要写成 YYYY-MM-DD：${day}`)
    process.exit(1)
  }

  if (!/^\d{1,2}:\d{2}$/.test(clock)) {
    console.error(`时刻要写成 HH:mm：${clock}`)
    process.exit(1)
  }

  const month = day.slice(0, 7)
  const file = join(THINKING_DIR, `${month}.md`)
  const existed = existsSync(file)
  const previous = existed ? await readFile(file, 'utf8') : ''
  const needsGap = existed && !previous.endsWith('\n')

  // 段首写完整日期 + 时刻：一个文件装一个月，只写时刻会看不出是哪天
  const stamp = `${day} ${clock.padStart(5, '0')}`
  const block = [
    stamp,
    '',
    text || undefined,
    links.length ? '' : undefined,
    ...links,
  ].filter(line => line !== undefined).join('\n')

  await mkdir(THINKING_DIR, { recursive: true })
  await appendFile(file, `${needsGap ? '\n' : ''}${previouslyEmpty(previous) ? '' : '\n---\n\n'}${block}\n`, 'utf8')

  console.info(`${file} 已追加一段`)
  if (links.length)
    console.info('跑一下 pnpm thinking:sync 把标题、封面抓回来')
}

function previouslyEmpty(previous: string) {
  return !previous.trim()
}

main().catch((error) => {
  console.error(error)
  process.exit(1)
})
