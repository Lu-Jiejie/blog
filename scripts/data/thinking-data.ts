import type { ThinkingEntry, ThinkingRef, ThinkingRefType } from '~/types'
import { createHash } from 'node:crypto'
import { readdir, readFile } from 'node:fs/promises'
import { join } from 'node:path'
import process from 'node:process'

/** 源文件：一个月一个 md，文件名就是年月 */
export const THINKING_DIR = 'data/thinking'
/** 演示条目（gitignore）：只有 dev 会读，不写真实随想也能看卡片形态 */
export const SAMPLE_DIR = 'data/thinking/sample'
/** 抓取缓存：一张表存下所有链接，别让缓存文件比随想还多 */
export const META_FILE = 'data/cache/thinking/meta.json'
export const SAMPLE_META_FILE = `${SAMPLE_DIR}/meta.json`
/** 封面必须落地（豆瓣防盗链），放在 public 下同源直出 */
export const PUBLIC_COVERS_DIR = 'public/data/thinking/covers'
export const PUBLIC_FAVICONS_DIR = 'public/data/thinking/favicons'
export const DOUBAN_FAVICON = 'data/thinking/favicons/douban.ico'

const MONTH_FILE = /^\d{4}-\d{2}\.md$/
// 独占一行的链接才算引用；句子里的链接就只是链接
const LINK_LINE = /^<?(https?:\/\/[^\s>]+)>?$/
// 段首的日期行：「2026-11-06」「11-06」「11月6日」，后面可以跟「21:30」
const DATE_PREFIX = /^(?:(\d{4})-)?(\d{1,2})[-/月](\d{1,2})日?(?:[\sT]+(\d{1,2}):(\d{2}))?(?:\s+|$)/
// 只写时刻：「21:30」，日期沿用上一段
const TIME_PREFIX = /^(\d{1,2}):(\d{2})(?:\s+|$)/

export type RefMeta = Omit<Partial<ThinkingRef>, 'url'>

export interface ParsedBlock {
  date: string
  index: number
  /** 手写的时刻，没写就不显示 */
  time?: string
  text?: string
  urls: string[]
}

export function urlKey(url: string) {
  return createHash('sha1').update(url).digest('hex').slice(0, 16)
}

export function defaultTypeOf(url: string): ThinkingRefType {
  let host = ''
  try {
    host = new URL(url).hostname.replace(/^www\./, '')
  }
  catch {
    return 'link'
  }

  if (host === 'b23.tv' || host.endsWith('bilibili.com'))
    return 'watched'
  if (host.endsWith('youtube.com') || host === 'youtu.be')
    return 'watched'
  if (host.endsWith('book.douban.com'))
    return 'reading'
  if (host.endsWith('douban.com') || host.endsWith('themoviedb.org'))
    return 'watched'
  if (host.endsWith('bangumi.tv') || host.endsWith('bgm.tv'))
    return 'watched'
  if (host.endsWith('music.163.com'))
    return 'music'
  if (host.endsWith('github.com'))
    return 'repo'
  if (host.endsWith('steampowered.com') || host.endsWith('steamcommunity.com'))
    return 'played'
  return 'link'
}

/**
 * 一段 = 一条随想；`---` 分段，段内独占行的链接是引用卡。
 * 段首可以写日期（「2026-11-06 21:30」「11-06」「11月6日」），不写就沿用上一段；
 * 同一天接写第二条时只写「21:30」也认。
 */
export function parseMonthFile(month: string, raw: string): ParsedBlock[] {
  const fallbackDate = `${month}-01`
  let lastDate = fallbackDate

  return raw
    .split(/^---\s*$/m)
    .map(chunk => chunk.trim())
    .filter(Boolean)
    .map((chunk, index) => {
      const urls: string[] = []
      const lines: string[] = []

      for (const line of chunk.split(/\r?\n/)) {
        const link = LINK_LINE.exec(line.trim())
        if (link)
          urls.push(link[1])
        else
          lines.push(line)
      }

      let date = lastDate
      let time: string | undefined
      const first = lines[0]?.trim() ?? ''
      const dated = DATE_PREFIX.exec(first)
      const timed = dated ? null : TIME_PREFIX.exec(first)

      if (dated) {
        const [, year, monthPart, dayPart, hour, minute] = dated
        const y = year ?? month.slice(0, 4)
        date = `${y}-${monthPart.padStart(2, '0')}-${dayPart.padStart(2, '0')}`
        if (hour && minute)
          time = `${hour.padStart(2, '0')}:${minute}`
        const rest = first.slice(dated[0].length).trim()
        if (rest)
          lines[0] = rest
        else
          lines.shift()
      }
      else if (timed) {
        time = `${timed[1].padStart(2, '0')}:${timed[2]}`
        const rest = first.slice(timed[0].length).trim()
        if (rest)
          lines[0] = rest
        else
          lines.shift()
      }

      lastDate = date

      const text = lines.join('\n').trim()
      return { date, index, time, text: text || undefined, urls }
    })
}

/** 没写时刻的段落按文件内顺序取递增的秒数，排序稳定又不显示出来 */
export function timestampOf(block: ParsedBlock): string {
  const [hour, minute] = block.time ? block.time.split(':') : ['12', '00']
  const second = block.time ? '00' : String(block.index % 60).padStart(2, '0')
  return `${block.date}T${hour}:${minute}:${second}+08:00`
}

/** 抓取缓存：一张 url → 卡片数据的表 */
export type MetaMap = Record<string, RefMeta>

export async function readMetaMap(root = process.cwd(), file = META_FILE): Promise<MetaMap> {
  try {
    return JSON.parse(await readFile(join(root, file), 'utf8')) as MetaMap
  }
  catch {
    return {}
  }
}

/** 键排序后写盘，diff 只反映真正变化的那几条 */
export function sortMetaMap(map: MetaMap): MetaMap {
  return Object.fromEntries(Object.entries(map).sort(([a], [b]) => a.localeCompare(b)))
}

/** 全部缓存合成一张 url → 卡片数据的表，正文里的引用卡靠它取数据（构建期注入，运行时零请求） */
export async function loadThinkingMeta(root = process.cwd(), includeSample = false): Promise<Record<string, ThinkingRef>> {
  const files = includeSample ? [META_FILE, SAMPLE_META_FILE] : [META_FILE]
  const map: Record<string, ThinkingRef> = {}

  for (const file of files) {
    for (const [url, meta] of Object.entries(await readMetaMap(root, file)))
      map[url] = { ...meta, type: meta.type ?? defaultTypeOf(url), url }
  }

  return map
}

export async function listMonthFiles(root = process.cwd(), dir = THINKING_DIR): Promise<string[]> {
  const names = await readdir(join(root, dir)).catch(() => [] as string[])
  return names.filter(name => MONTH_FILE.test(name)).sort()
}

export interface LoadedThinking {
  entries: ThinkingEntry[]
  warnings: string[]
}

/**
 * 源文件 + 抓取缓存合成页面直接可用的数据；渲染侧永远不联网。
 * `includeSample` 只给 dev 用：`data/thinking/sample/`（gitignore）里放几个假条目，
 * 不写真实随想也能把卡片的每种形态看到。
 */
export async function loadThinkingEntries(root = process.cwd(), includeSample = false): Promise<LoadedThinking> {
  const entries: ThinkingEntry[] = []
  const warnings: string[] = []
  const seen = new Set<string>()

  // 真数据先读，演示条目只补时间戳没被占用的段，同一时刻永远以真数据为准
  const sources: Array<[dir: string, metaFile: string]> = [[THINKING_DIR, META_FILE]]
  if (includeSample)
    sources.push([SAMPLE_DIR, SAMPLE_META_FILE])

  for (const [dir, metaFile] of sources) {
    const metaMap = await readMetaMap(root, metaFile)

    for (const name of await listMonthFiles(root, dir)) {
      const raw = await readFile(join(root, dir, name), 'utf8')

      for (const block of parseMonthFile(name.slice(0, 7), raw)) {
        const timestamp = timestampOf(block)
        if (seen.has(timestamp))
          continue

        if (block.urls.length > 2)
          warnings.push(`${dir === SAMPLE_DIR ? '示例' : ''}${name} 第 ${block.index + 1} 段有 ${block.urls.length} 个链接`)
        if (block.urls.length && !block.text)
          warnings.push(`${dir === SAMPLE_DIR ? '示例' : ''}${name} 第 ${block.index + 1} 段只有链接没有正文`)

        const refs: ThinkingRef[] = block.urls.map((url) => {
          const meta = metaMap[url] ?? {}
          return { ...meta, type: meta.type ?? defaultTypeOf(url), url }
        })

        if (!block.text && !refs.length)
          continue

        seen.add(timestamp)
        entries.push({
          timestamp,
          time: block.time,
          text: block.text,
          refs: refs.length ? refs : undefined,
        })
      }
    }
  }

  entries.sort((a, b) => b.timestamp.localeCompare(a.timestamp))
  return { entries, warnings }
}
