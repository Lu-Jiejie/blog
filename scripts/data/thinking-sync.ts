import type { RefMeta } from './thinking-data'
import type { ThinkingRefType } from '~/types'
import { existsSync } from 'node:fs'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import process from 'node:process'
import glob from 'fast-glob'
// sharp 的声明文件没在 exports 里，和 scripts/tools/process-photos.ts 是同一个已知问题
// @ts-expect-error sharp 没有可解析的类型声明
import sharp from 'sharp'
import { createLogger } from '../shared/log'
import {
  defaultTypeOf,
  listMonthFiles,
  META_FILE,
  parseMonthFile,
  PUBLIC_COVERS_DIR,
  readMetaMap,
  SAMPLE_DIR,
  SAMPLE_META_FILE,
  sortMetaMap,
  THINKING_DIR,
  urlKey,
} from './thinking-data'

const UA_IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1'
const UA_BROWSER = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36'
const UA_BOT = 'Lu-Jiejie/blog (+https://github.com/Lu-Jiejie/blog)'

const root = process.cwd()
const force = process.argv.includes('--force')
// --sample 只处理演示目录：缓存与封面都落在演示目录里，不混进真实数据
const sample = process.argv.includes('--sample')
const log = createLogger(sample ? 'thinking:sample' : 'thinking:sync')
const metaFile = sample ? SAMPLE_META_FILE : META_FILE
const coverRoot = sample ? 'public/data/thinking/sample-covers' : PUBLIC_COVERS_DIR
const faviconCacheFile = sample ? `${SAMPLE_DIR}/favicons.json` : 'data/cache/thinking/favicons.json'
const faviconDir = sample ? 'public/data/favicons-sample' : 'public/data/favicons'

async function request(url: string, init: RequestInit = {}, timeout = 15000) {
  const res = await fetch(url, { ...init, signal: AbortSignal.timeout(timeout) })
  if (!res.ok)
    throw new Error(`HTTP ${res.status}`)
  return res
}

function json<T>(url: string, headers: Record<string, string>, timeout?: number) {
  return request(url, { headers }, timeout).then(res => res.json() as Promise<T>)
}

function text(url: string, headers: Record<string, string>, timeout?: number) {
  return request(url, { headers }, timeout).then(res => res.text())
}

function decodeEntities(raw: string) {
  return raw
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, '\'')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
}

function metaTag(html: string, key: string) {
  const re = new RegExp(`<meta[^>]+(?:property|name)=["']${key}["'][^>]*content=["']([^"']*)["']`, 'i')
  return decodeEntities(re.exec(html)?.[1]?.trim() ?? '') || undefined
}

function titleTag(html: string) {
  const raw = /<title[^>]*>([\s\S]*?)<\/title>/i.exec(html)?.[1] ?? ''
  return decodeEntities(raw.replace(/\s+/g, ' ').trim()) || undefined
}

function truncate(value: string | undefined, limit: number) {
  if (!value)
    return undefined
  const flat = value.replace(/\s+/g, ' ').trim()
  return flat.length > limit ? `${flat.slice(0, limit)}…` : flat
}

function doubanId(url: string) {
  return /\/subject\/(\d+)/.exec(url)?.[1] ?? /\/(?:movie|book)\/(\d+)/.exec(url)?.[1]
}

function bilibiliId(url: string) {
  return /\/video\/(BV\w+)/i.exec(url)?.[1] ?? new URL(url).searchParams.get('bvid') ?? undefined
}

function youtubeId(url: string) {
  const parsed = new URL(url)
  if (parsed.hostname === 'youtu.be')
    return parsed.pathname.slice(1)
  return parsed.searchParams.get('v') ?? /\/shorts\/([\w-]+)/.exec(url)?.[1] ?? undefined
}

function bangumiId(url: string) {
  return /\/subject\/(\d+)/.exec(url)?.[1] ?? new URL(url).searchParams.get('subject_id') ?? undefined
}

function neteaseId(url: string) {
  const parsed = new URL(url)
  // 网易云分享出来的链接常是 https://music.163.com/#/song?id=xxx，id 在 hash 里
  const fromHash = new URLSearchParams(parsed.hash.split('?')[1] ?? '').get('id')
  return parsed.searchParams.get('id') ?? fromHash ?? /\/song\/(\d+)/.exec(url)?.[1] ?? undefined
}

function githubRepo(url: string) {
  const match = /github\.com\/([^/]+)\/([^/?#]+)/.exec(url)
  return match ? `${match[1]}/${match[2]}` : undefined
}

function steamAppId(url: string) {
  // 商店页是 /app/<id>，社区里的单条测评是 /profiles/<steamid>/recommended/<id>
  return /\/app\/(\d+)/.exec(url)?.[1] ?? /\/recommended\/(\d+)/.exec(url)?.[1]
}

function pageTitle(url: string) {
  return decodeURIComponent(new URL(url).pathname.split('/').filter(Boolean).pop() ?? '') || new URL(url).hostname
}

async function doubanMeta(url: string): Promise<RefMeta> {
  const kind = new URL(url).hostname.startsWith('book.') ? 'book' : 'movie'
  const id = doubanId(url)
  if (!id)
    throw new Error('没有解析出豆瓣条目 id')

  const headers = { 'User-Agent': UA_IPHONE, 'Referer': `https://m.douban.com/${kind}/${id}/` }
  const data = await json<any>(`https://m.douban.com/rexxar/api/v2/${kind}/${id}`, headers)
  const card = String(data.card_subtitle ?? '')
  const segments = card.split('/').map((part: string) => part.trim()).filter(Boolean)
  const year = (/\d{4}/.exec(segments[0] ?? '') ?? [])[0]

  return {
    type: kind === 'book' ? 'reading' : 'watched',
    title: data.title,
    subtitle: [kind === 'book' ? '图书' : '电影', year, segments[2]].filter(Boolean).join(' · '),
    description: truncate(data.intro, 150),
    rating: typeof data.rating?.value === 'number' ? data.rating.value : undefined,
    cover: data.cover_url ?? data.pic?.large,
  }
}

async function bilibiliMeta(url: string): Promise<RefMeta> {
  const bvid = bilibiliId(url)
  if (!bvid)
    throw new Error('没有解析出 BV 号')

  const data = await json<any>(`https://api.bilibili.com/x/web-interface/view?bvid=${bvid}`, { 'User-Agent': UA_BROWSER })
  if (data.code !== 0)
    throw new Error(data.message ?? 'bilibili 接口返回异常')

  const d = data.data
  return {
    type: 'watched',
    title: d.title,
    subtitle: ['哔哩哔哩', d.owner?.name, d.tname].filter(Boolean).join(' · '),
    description: truncate(d.desc, 150),
    cover: d.pic,
  }
}

async function youtubeMeta(url: string): Promise<RefMeta> {
  const id = youtubeId(url)
  if (!id)
    throw new Error('没有解析出视频 id')

  const d = await json<any>(`https://www.youtube.com/oembed?url=https://www.youtube.com/watch?v=${id}&format=json`, { 'User-Agent': UA_BROWSER })
  return {
    type: 'watched',
    title: d.title,
    subtitle: ['YouTube', d.author_name].filter(Boolean).join(' · '),
    cover: `https://i.ytimg.com/vi/${id}/hqdefault.jpg`,
  }
}

async function bangumiMeta(url: string): Promise<RefMeta> {
  const id = bangumiId(url)
  if (!id)
    throw new Error('没有解析出条目 id')

  const d = await json<any>(`https://api.bgm.tv/v0/subjects/${id}`, { 'User-Agent': UA_BOT })
  return {
    type: 'watched',
    title: d.name_cn || d.name,
    subtitle: ['Bangumi', (/\d{4}/.exec(d.date ?? '') ?? [])[0]].filter(Boolean).join(' · '),
    description: truncate(d.summary, 150),
    rating: d.rating?.score || undefined,
    cover: d.images?.large,
  }
}

async function neteaseMeta(url: string): Promise<RefMeta> {
  const id = neteaseId(url)
  if (!id)
    throw new Error('没有解析出歌曲 id')

  const headers = { 'User-Agent': UA_BROWSER, 'Referer': 'https://music.163.com/' }
  const d = await json<any>(`https://music.163.com/api/song/detail/?id=${id}&ids=[${id}]`, headers)
  const song = d.songs?.[0]
  if (!song)
    throw new Error('网易云没有返回歌曲')

  return {
    type: 'music',
    title: song.name,
    subtitle: ['网易云音乐', song.artists?.map((a: any) => a.name).join(' / ')].filter(Boolean).join(' · '),
    cover: song.album?.picUrl,
  }
}

async function githubMeta(url: string): Promise<RefMeta> {
  const repo = githubRepo(url)
  if (!repo)
    throw new Error('没有解析出仓库')

  const d = await json<any>(`https://api.github.com/repos/${repo}`, { 'User-Agent': UA_BOT, 'Accept': 'application/vnd.github+json' })
  return {
    type: 'repo',
    title: d.full_name,
    subtitle: ['GitHub', d.language].filter(Boolean).join(' · '),
    description: truncate(d.description, 150),
    stars: typeof d.stargazers_count === 'number' ? d.stargazers_count : undefined,
  }
}

async function steamMeta(url: string): Promise<RefMeta> {
  const appid = steamAppId(url)
  if (!appid)
    throw new Error('没有解析出 appid')

  const payload = await json<Record<string, { success: boolean, data?: any }>>(
    `https://store.steampowered.com/api/appdetails?appids=${appid}&l=schinese&cc=cn`,
    { 'User-Agent': UA_BROWSER },
  )
  const game = payload?.[appid]?.data
  if (!game)
    throw new Error('steam 没有返回条目')

  const kinds: Record<string, string> = { game: '游戏', dlc: '扩展包', demo: '试玩版', music: '原声' }
  const year = (/\d{4}/.exec(game.release_date?.date ?? '') ?? [])[0]
  const cover = `https://shared.akamai.steamstatic.com/store_item_assets/steam/apps/${appid}/library_600x900.jpg`

  return {
    type: 'played',
    title: game.name,
    subtitle: [kinds[game.type] ?? '游戏', game.genres?.[0]?.description, game.release_date?.coming_soon ? '即将推出' : year].filter(Boolean).join(' · '),
    description: truncate(game.short_description, 150),
    cover,
  }
}

async function wikipediaMeta(url: string): Promise<RefMeta> {
  const parsed = new URL(url)
  const title = decodeURIComponent(parsed.pathname.replace(/^\/wiki\//, ''))
  if (!title)
    throw new Error('没有解析出词条名')
  if (!parsed.hostname.startsWith('zh.'))
    throw new Error('只处理中文维基')

  const headers = { 'User-Agent': UA_BOT, 'Accept-Language': 'zh-CN,zh;q=0.9' }
  const d = await json<any>(`https://${parsed.hostname}/api/rest_v1/page/summary/${encodeURIComponent(title)}`, headers)
  if (!d.extract || d.type === 'disambiguation')
    throw new Error('词条为空或消歧义页')

  const display = /mw-page-title-main[^>]*>([^<]+)</.exec(d.displaytitle ?? '')?.[1] ?? d.title
  const short = d.description ? String(d.description) : ''
  const extract = String(d.extract).replace(/^(《[^》]+》)（[^）]+）/, '$1')

  return {
    type: 'link',
    title: display,
    subtitle: ['维基百科', short].filter(Boolean).join(' · '),
    description: truncate(extract, 130),
    cover: d.thumbnail?.source,
  }
}

async function fallbackMeta(url: string): Promise<RefMeta> {
  const host = new URL(url).hostname
  const headers: Record<string, string> = host.endsWith('tieba.baidu.com')
    ? { 'User-Agent': UA_IPHONE, 'Cookie': 'BAIDUID=00000000000000000000000000000000:FG=1' }
    : { 'User-Agent': UA_BROWSER }

  const target = host.endsWith('tieba.baidu.com')
    ? url.replace('tieba.baidu.com/p/', 'tieba.baidu.com/mo/q/m?kz=')
    : url
  const html = await text(target, headers)

  return {
    title: metaTag(html, 'og:title') ?? titleTag(html) ?? pageTitle(url),
    description: truncate(metaTag(html, 'og:description') ?? metaTag(html, 'description'), 150),
    cover: metaTag(html, 'og:image'),
  }
}

type Handler = (url: string) => Promise<RefMeta>

const HANDLERS: Array<[RegExp, Handler]> = [
  [/(?:^|\.)book\.douban\.com$|(?:^|\.)movie\.douban\.com$/, doubanMeta],
  [/(?:^|\.)bilibili\.com$/, bilibiliMeta],
  [/(?:^|\.)youtube\.com$|^youtu\.be$/, youtubeMeta],
  [/(?:^|\.)bangumi\.tv$|(?:^|\.)bgm\.tv$/, bangumiMeta],
  [/(?:^|\.)music\.163\.com$/, neteaseMeta],
  [/(?:^|\.)github\.com$/, githubMeta],
  [/(?:^|\.)(?:steampowered|steamcommunity)\.com$/, steamMeta],
  [/(?:^|\.)wikipedia\.org$/, wikipediaMeta],
]

function handlerOf(url: string) {
  const host = new URL(url).hostname.replace(/^www\./, '')
  return HANDLERS.find(([pattern]) => pattern.test(host))?.[1] ?? fallbackMeta
}

/** 豆瓣的图不带 Referer 就是 418，必须落进仓库自己发 */
const NEEDS_DOWNLOAD = /(?:^|\.)douban(?:io)?\.com$/

async function localizeCover(url: string | undefined, key: string, referer?: string): Promise<string | undefined> {
  if (!url || !NEEDS_DOWNLOAD.test(new URL(url).hostname))
    return url

  const target = join(root, coverRoot, `${key}.webp`)
  if (existsSync(target) && !force)
    return `${coverRoot.replace(/^public\//, '')}/${key}.webp`

  await mkdir(join(root, coverRoot), { recursive: true })
  const res = await request(url, { headers: { 'User-Agent': UA_IPHONE, 'Referer': referer ?? 'https://m.douban.com/' } })
  const buffer = new Uint8Array(await res.arrayBuffer())
  await sharp(buffer).resize({ width: 720, withoutEnlargement: true }).webp({ quality: 88 }).toFile(target)
  return `${coverRoot.replace(/^public\//, '')}/${key}.webp`
}

interface FaviconEntry {
  file: string
}

async function readFaviconCache() {
  try {
    return JSON.parse(await readFile(join(root, faviconCacheFile), 'utf8')) as Record<string, FaviconEntry>
  }
  catch {
    return {} as Record<string, FaviconEntry>
  }
}

function sortJson<T>(record: Record<string, T>) {
  return Object.fromEntries(Object.entries(record).sort(([a], [b]) => a.localeCompare(b)))
}

/** ICO 里的图要么是内嵌 PNG，要么是 BMP DIB；先取出内嵌 PNG */
function extractIcoPng(buffer: Uint8Array) {
  const view = new DataView(buffer.buffer, buffer.byteOffset, buffer.byteLength)
  if (view.getUint16(0, true) !== 0 || view.getUint16(2, true) !== 1)
    return null

  const count = view.getUint16(4, true)
  for (let i = 0; i < count; i++) {
    const at = 6 + i * 16
    const offset = view.getUint32(at + 12, true)
    const size = view.getUint32(at + 8, true)
    if (buffer[offset] === 0x89 && buffer[offset + 1] === 0x50)
      return buffer.subarray(offset, offset + size)
  }
  return null
}

/** 32 位 BMP 条目：深色图标多半只有 .ico，sharp 解不了，自己拆 */
function decodeIcoBitmap(buffer: Uint8Array) {
  const view = new DataView(buffer.buffer, buffer.byteOffset, buffer.byteLength)
  if (view.getUint16(0, true) !== 0 || view.getUint16(2, true) !== 1)
    return null

  const count = view.getUint16(4, true)
  const entries = Array.from({ length: count }, (_, i) => {
    const at = 6 + i * 16
    return {
      width: view.getUint8(at) || 256,
      bitDepth: view.getUint16(at + 6, true),
      offset: view.getUint32(at + 12, true),
    }
  })

  const bitmap = entries
    .filter(entry => entry.bitDepth === 32)
    .sort((a, b) => b.width - a.width)[0]
  if (!bitmap)
    return null

  const headerSize = view.getUint32(bitmap.offset, true)
  const width = view.getInt32(bitmap.offset + 4, true)
  const height = view.getInt32(bitmap.offset + 8, true) / 2
  const start = bitmap.offset + headerSize
  const stride = width * 4
  if (!width || !height || start + height * stride > buffer.byteLength)
    return null

  const data = new Uint8Array(width * height * 4)
  for (let y = 0; y < height; y++) {
    const row = start + (height - 1 - y) * stride
    for (let x = 0; x < width; x++) {
      const from = row + x * 4
      const to = (y * width + x) * 4
      data[to] = buffer[from + 2]
      data[to + 1] = buffer[from + 1]
      data[to + 2] = buffer[from]
      data[to + 3] = buffer[from + 3]
    }
  }
  return { width, height, data }
}

/** 统一成 RGBA 像素，PNG / SVG / ICO 都能吃 */
async function readIcon(buffer: Uint8Array) {
  const png = extractIcoPng(buffer)
  if (png) {
    try {
      const { data, info } = await sharp(png).ensureAlpha().raw().toBuffer({ resolveWithObject: true })
      return { data, width: info.width, height: info.height }
    }
    catch {}
  }

  const bitmap = decodeIcoBitmap(buffer)
  if (bitmap)
    return bitmap

  try {
    const { data, info } = await sharp(buffer).ensureAlpha().raw().toBuffer({ resolveWithObject: true })
    return { data, width: info.width, height: info.height }
  }
  catch {
    return null
  }
}

/**
 * 把 favicon 收进仓库：生产环境从同源直取，不再等外部图标库。
 * 优先 favicon.ico——浏览器标签页显示的就是它，跟着用才不会跟用户看到的图标对不上。
 */
async function localizeFavicon(host: string): Promise<FaviconEntry | null> {
  const sources = [
    `https://${host}/favicon.ico`,
    `https://${host}/apple-touch-icon.png`,
    // 前两个都没有才问 Google，它给子域回图常常是错的
    `https://www.google.com/s2/favicons?domain=${host}&sz=64`,
  ]

  for (const source of sources) {
    try {
      const res = await request(source, { headers: { 'User-Agent': UA_BROWSER, 'Referer': `https://${host}/` } })
      if (!res.ok)
        continue

      const icon = await readIcon(new Uint8Array(await res.arrayBuffer()))
      if (!icon)
        continue

      const resize = { width: 32, height: 32, fit: 'contain' as const, background: { r: 0, g: 0, b: 0, alpha: 0 } }
      const file = `${faviconDir.replace(/^public\//, '')}/${host}.png`
      await mkdir(join(root, faviconDir), { recursive: true })
      await sharp(icon.data, { raw: { width: icon.width, height: icon.height, channels: 4 } })
        .resize(resize)
        .png({ compressionLevel: 9 })
        .toFile(join(root, 'public', file))

      return { file }
    }
    catch {
      // 换下一个源，都拿不到就留空
    }
  }

  return null
}

const POSTS_DIR = 'pages/posts'
const REF_BLOCK = /^```ref[ \t]*\r?\n([\s\S]*?)^```/gm

/** 正文里的 ```ref 围栏也算引用：跟随想共用同一份缓存 */
async function collectPostUrls() {
  const urls = new Set<string>()
  const files = await glob('**/*.md', { cwd: join(root, POSTS_DIR) }).catch(() => [] as string[])
  for (const file of files) {
    const raw = await readFile(join(root, POSTS_DIR, file), 'utf8')
    for (const match of raw.matchAll(REF_BLOCK)) {
      const url = match[1].trim().split(/\s+/)[0]
      if (/^https?:\/\//.test(url))
        urls.add(url)
    }
  }
  return [...urls]
}

async function collectUrls() {
  const urls = new Set<string>()
  const dir = sample ? SAMPLE_DIR : THINKING_DIR
  for (const name of await listMonthFiles(root, dir)) {
    const raw = await readFile(join(root, dir, name), 'utf8')
    for (const block of parseMonthFile(name.slice(0, 7), raw)) {
      for (const url of block.urls)
        urls.add(url)
    }
  }
  // 演示模式只抓演示目录，别去碰真实文章
  if (!sample) {
    for (const url of await collectPostUrls())
      urls.add(url)
  }
  return [...urls]
}

async function main() {
  const elapsed = log.timer()
  const urls = await collectUrls()
  const map = await readMetaMap(root, metaFile)
  let fetched = 0
  let failed = 0

  for (const url of urls) {
    if (!force && map[url])
      continue

    const key = urlKey(url)
    const type: ThinkingRefType = defaultTypeOf(url)
    let meta: RefMeta
    try {
      meta = await handlerOf(url)(url)
    }
    catch (error) {
      failed += 1
      log.warn(`${url} 抓取失败：${(error as Error).message}（降级成纯链接卡）`)
      meta = {}
    }

    try {
      const referer = /(?:^|\.)douban\.com$/.test(new URL(url).hostname) ? url : undefined
      meta.cover = await localizeCover(meta.cover, key, referer)
    }
    catch (error) {
      log.warn(`${url} 封面下载失败：${(error as Error).message}`)
      meta.cover = undefined
    }

    map[url] = { type, ...meta }
    fetched += 1
  }

  // 第二轮补 favicon：主机名有缓存就跳过，只抓新出现的站点
  const faviconCache = await readFaviconCache()
  let favicons = 0
  for (const url of urls) {
    const entry = map[url]
    if (!entry)
      continue

    const host = new URL(url).hostname
    if (!(host in faviconCache)) {
      const got = await localizeFavicon(host)
      faviconCache[host] = got ?? { file: '' }
      if (!got)
        log.warn(`${host} 没有可用的 favicon，卡片退化成地球图标`)
      else
        favicons += 1
    }

    const cached = faviconCache[host]
    if (cached.file && entry.favicon !== cached.file) {
      entry.favicon = cached.file
      favicons += 1
    }
  }

  if (favicons)
    await mkdir(dirname(join(root, faviconCacheFile)), { recursive: true })
  if (favicons)
    await writeFile(join(root, faviconCacheFile), `${JSON.stringify(sortJson(faviconCache), null, 2)}\n`)

  if (fetched || favicons) {
    await mkdir(dirname(join(root, metaFile)), { recursive: true })
    await writeFile(join(root, metaFile), `${JSON.stringify(sortMetaMap(map), null, 2)}
`)
  }

  const kept = urls.filter(url => map[url]).length
  const details = [
    `${urls.length} 条链接`,
    `抓取 ${fetched}`,
    `缓存命中 ${kept - fetched}`,
    `补图标 ${favicons}`,
  ]
  if (failed)
    details.push(`${failed} 条失败已降级`)
  details.push(elapsed())
  log.info(details.join(' · '))
}

main().catch((error) => {
  console.error(error)
  process.exit(1)
})
