export type PostCategory = 'tech' | 'essay'

export interface PostFrontmatter {
  title: string
  date: string
  type?: string
  /** 文章分栏：技术/文艺，决定正文气质与列表归类，缺省按技术处理 */
  category?: PostCategory
  description?: string
  tags?: string[]
  place?: string
  /** 由 EdgeEver 发布的文章才有；有它在就不要在仓库里手改这篇 */
  note_id?: string
  source?: 'edgeever' | 'local'
}

export interface TocItem {
  depth: number
  slug: string
  text: string
}

export interface MidiTrack {
  name: string
  artist: string
  path: string
}

/** 随想引用卡片的类型，决定卡片外观 */
export type ThinkingRefType = 'watched' | 'reading' | 'played' | 'link' | 'music' | 'repo'

export interface ThinkingRef {
  type: ThinkingRefType
  url: string
  title?: string
  /** 副标题：影视是「电影 · 2001」，音乐是歌手，仓库是主语言 */
  subtitle?: string
  /** 豆瓣评分，十分制，只有影视和书会带 */
  rating?: number
  /** 仓库的 star 数，只有 type=repo 时出现 */
  stars?: number
  /** 一句话简介，抓来的文案快照 */
  description?: string
  cover?: string
  /** 构建期收进仓库的图标路径（data/favicons/<host>.png）；空着就退化成地球图标 */
  favicon?: string
}

export interface ThinkingEntry {
  /** 东八区、毫秒精度的 ISO 串，字典序即时间序 */
  timestamp: string
  /** 手写的时刻（`20:10`）；没写就不显示时分 */
  time?: string
  text?: string
  images?: string[]
  /** 一段里独占一行的链接，按出现顺序，一条随想可以挂多张卡 */
  refs?: ThinkingRef[]
}

/** 收藏页的四个分栏，同时也是 URL 里的 ?type= */
export type CollectionType = 'anime' | 'movie' | 'book' | 'game'

export interface CollectionItem {
  /** 中文名，列表展示的就是它 */
  name: string
  creator?: string | string[]
  note?: string
  /** 中文维基的词条名，缺省时用 name 直接拼 */
  wikiKeyword?: string
  /** 中文维基没有对应条目时，个别条目手写了跳转地址 */
  wikiUrlFallback?: string
}

export type Collection = Record<CollectionType, CollectionItem[]>

export interface SteamUser {
  id: string
  name: string
  avatar: string
  createdTime: number
  lastLogOffTime: number
}

export interface SteamGame {
  id: number
  /** 中文游戏名；拿不到中文时是 Steam 上的原名 */
  name: string
  playtimeForever: number
  timeLastPlayed: number
  icon: string
  /** 商店页，非 Steam 条目是手写的资料页 */
  link: string
  /** shortcut：非 Steam 游戏（模拟器、家庭自制），没有商店页 */
  kind?: 'steam' | 'shortcut'
}

/** 机器抓的 Steam 快照（data/snapshots/steam.json） */
export interface SteamSnapshot {
  syncedAt?: string
  user?: SteamUser
  games: SteamGame[]
}

/** 人写的补录条目：api 里没有的 id 只能从这里来 */
export interface SteamManualEntry {
  id: number
  kind?: 'shortcut'
  name?: string
  playtime?: number
  lastPlayed?: number
  cover?: string
  link?: string
}

/** data/manual/steam.ts 的形状 */
export interface SteamManual {
  /** appid → 中文名覆盖，对抓取到的和补录的都生效 */
  names?: Record<string, string>
  entries?: SteamManualEntry[]
  /** 要隐藏的条目：写 appid 或游戏名（忽略大小写与首尾空格）都行 */
  hidden?: (number | string)[]
}

export interface Project {
  name: string
  link: string
  description: string
  icon: string
  icon_dark?: string
  icon_css?: string
  icon_hover_css?: string
  /** 字形图标的字号，覆盖默认的 1.875rem；个别图标自带的留白不一样，视觉上会显大 */
  glyph_size?: string
  category: string
}

export type Projects = Record<string, Project[]>

export interface BangumiAnime {
  id: number
  date: string
  name: string
  name_cn: string
  summary: string
  tags: { name: string, count: number }[]
  pic: string
  updated_at: string
}

export interface GithubContributionDay {
  date: string
  count: number
  level: number
}

export interface GithubContributions {
  total: number
  weeks: GithubContributionDay[][]
}

export type GithubLanguages = Record<string, {
  bytes: number
  color: string
  percentage: number
}>

export interface NeteaseSong {
  name: string
  artist: string
  album: string
  pic: string
  id: number
  url: string
  score: number
}
