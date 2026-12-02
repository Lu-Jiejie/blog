import type { ThinkingEntry, ThinkingRef, ThinkingRefType } from '~/types'
import { createHash } from 'node:crypto'
import { readdir, readFile } from 'node:fs/promises'
import { join } from 'node:path'
import process from 'node:process'

/** 源文件：一天一个 md，文件名就是日期 */
export const THINKING_DIR = 'data/thinking'
/** 演示条目（gitignore）：只有 dev 会读，不写真实随想也能看卡片形态 */
export const SAMPLE_DIR = 'data/thinking/sample'
/** 抓取缓存：一条链接一个 json，按 url 指纹命名 */
export const META_DIR = 'data/cache/thinking/meta'
/** 封面必须落地（豆瓣防盗链），放在 public 下同源直出 */
export const PUBLIC_COVERS_DIR = 'public/data/thinking/covers'
export const PUBLIC_FAVICONS_DIR = 'public/data/thinking/favicons'
export const DOUBAN_FAVICON = 'data/thinking/favicons/douban.ico'

const DAY_FILE = /^\d{4}-\d{2}-\d{2}\.md$/
// 独占一行的链接才算引用；句子里的链接就只是链接
const LINK_LINE = /^<?(https?:\/\/[^\s>]+)>?$/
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

/** 一段 = 一条随想；`---` 分段，段内独占行的链接是引用卡 */
export function parseDayFile(date: string, raw: string): ParsedBlock[] {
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

      // 段首可以写「20:10」，后面跟不跟正文都行
      let time: string | undefined
      const first = lines[0]?.trim() ?? ''
      const stamped = TIME_PREFIX.exec(first)
      if (stamped) {
        time = `${stamped[1].padStart(2, '0')}:${stamped[2]}`
        const rest = first.slice(stamped[0].length).trim()
        if (rest)
          lines[0] = rest
        else
          lines.shift()
      }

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

export async function readMeta(url: string, root = process.cwd(), dir = META_DIR): Promise<RefMeta> {
  try {
    return JSON.parse(await readFile(join(root, dir, `${urlKey(url)}.json`), 'utf8')) as RefMeta
  }
  catch {
    return {}
  }
}

/** 全部缓存合成一张 url → 卡片数据的表，正文里的引用卡靠它取数据（构建期注入，运行时零请求） */
export async function loadThinkingMeta(root = process.cwd(), includeSample = false): Promise<Record<string, ThinkingRef>> {
  const map: Record<string, ThinkingRef> = {}
  const dirs = includeSample ? [META_DIR, `${SAMPLE_DIR}/meta`] : [META_DIR]

  for (const dir of dirs) {
    const names = await readdir(join(root, dir)).catch(() => [] as string[])
    for (const name of names) {
      if (!name.endsWith('.json'))
        continue
      try {
        const meta = JSON.parse(await readFile(join(root, dir, name), 'utf8')) as ThinkingRef
        if (meta.url)
          map[meta.url] = { ...meta, type: meta.type ?? defaultTypeOf(meta.url) }
      }
      catch {}
    }
  }

  return map
}

export async function listDayFiles(root = process.cwd(), dir = THINKING_DIR): Promise<string[]> {
  const names = await readdir(join(root, dir)).catch(() => [] as string[])
  return names.filter(name => DAY_FILE.test(name)).sort()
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

  const real = await listDayFiles(root)
  const files: Array<[dir: string, name: string]> = real.map(name => [THINKING_DIR, name])

  // 演示条目只补真实文件里没有的日期，同名时永远以真数据为准
  if (includeSample) {
    for (const name of await listDayFiles(root, SAMPLE_DIR)) {
      if (!real.includes(name))
        files.push([SAMPLE_DIR, name])
    }
  }

  for (const [dir, name] of files.sort((a, b) => a[1].localeCompare(b[1]))) {
    const raw = await readFile(join(root, dir, name), 'utf8')
    // 演示条目自带一份 meta，不跟真实缓存混在一起
    const metaDir = dir === SAMPLE_DIR ? `${SAMPLE_DIR}/meta` : META_DIR
    for (const block of parseDayFile(name.slice(0, 10), raw)) {
      if (block.urls.length > 2)
        warnings.push(`${name} 第 ${block.index + 1} 段有 ${block.urls.length} 个链接`)
      if (block.urls.length && !block.text)
        warnings.push(`${name} 第 ${block.index + 1} 段只有链接没有正文`)

      const refs: ThinkingRef[] = []
      for (const url of block.urls) {
        const meta = await readMeta(url, root, metaDir)
        refs.push({ type: defaultTypeOf(url), url, ...meta })
      }

      if (!block.text && !refs.length)
        continue

      entries.push({
        timestamp: timestampOf(block),
        time: block.time,
        text: block.text,
        refs: refs.length ? refs : undefined,
      })
    }
  }

  entries.sort((a, b) => b.timestamp.localeCompare(a.timestamp))
  return { entries, warnings }
}
