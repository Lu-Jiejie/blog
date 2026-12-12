import type { GameId, PlayniteLibrary, SteamGame, SteamSnapshot, SteamUser } from '~/types'
import localLibrary from '@data/local/playnite.json'
import { steamManual } from '@data/manual/steam'
import snapshot from 'virtual:steam'

/** 起过 Steam 快捷方式的 appid 从 2³¹ 起，真实商店 appid 永远小于它 */
const SHORTCUT_LIMIT = 2147483648

function storeUrl(id: GameId) {
  return typeof id === 'number' && id < SHORTCUT_LIMIT
    ? `https://store.steampowered.com/app/${id}`
    : ''
}

/** 商店头图；带 appid 的游戏不必再往仓库里塞图片 */
function headerUrl(id: GameId) {
  return typeof id === 'number' && id < SHORTCUT_LIMIT
    ? `https://cdn.cloudflare.steamstatic.com/steam/apps/${id}/header.jpg`
    : ''
}

/** 站内图片写成仓库相对路径，外链原样返回 */
function assetUrl(file?: string | null) {
  if (!file)
    return ''
  return /^https?:\/\//.test(file) ? file : `/${file.replace(/^\/+/, '')}`
}

/**
 * 三层合成：抓取快照（data/snapshots/steam.json）→ Playnite 本地库
 * （data/local/playnite.json）→ 人写的补录与覆盖（data/manual/steam.ts）→ hidden 过滤。
 *
 * 三层用同一套语义：靠前的层已经给了值就不动它，只补前面缺的字段；时长与最近游玩时间取较大值，
 * 因为 Playnite 可能比 Steam API 更新得晚。人写的 `cover` 是唯一的例外，它会盖掉前两层
 * （商店头图不如自选的网格图好看）。
 */
function mergeGames(api: SteamSnapshot, local: PlayniteLibrary): SteamGame[] {
  const byId = new Map<string, SteamGame>()

  for (const game of api.games) {
    byId.set(String(game.id), {
      ...game,
      cover: assetUrl(game.cover),
      link: game.link || storeUrl(game.id),
    })
  }

  for (const entry of local.games ?? []) {
    const key = String(entry.id)
    const prev = byId.get(key)

    // 已经在 Steam 官方数据里：只补它缺的，时长取较大值
    if (prev) {
      prev.playtimeForever = Math.max(prev.playtimeForever, entry.playtimeForever)
      prev.timeLastPlayed = Math.max(prev.timeLastPlayed, entry.timeLastPlayed)
      prev.cover ||= assetUrl(entry.cover)
      prev.link ||= entry.link ?? ''
      continue
    }

    byId.set(key, {
      id: entry.id,
      name: entry.name,
      playtimeForever: entry.playtimeForever,
      timeLastPlayed: entry.timeLastPlayed,
      // 列表行封面是 460x215 的横条：Playnite 那边导出的 cover 就是同比例的 920x430 网格图
      // （SteamGridDB），取不到才退回商店头图
      cover: assetUrl(entry.cover) || headerUrl(entry.id),
      link: entry.link || storeUrl(entry.id),
    })
  }

  for (const entry of steamManual.entries ?? []) {
    const key = String(entry.id)
    const prev = byId.get(key)
    // 与前两层同一套语义：名字和封面由人写的那份说了算，其余一律只补缺、时长取较大值
    byId.set(key, {
      id: entry.id,
      name: entry.name ?? prev?.name ?? `未知游戏 (${entry.id})`,
      playtimeForever: Math.max(prev?.playtimeForever ?? 0, entry.playtime ?? 0),
      timeLastPlayed: Math.max(prev?.timeLastPlayed ?? 0, entry.lastPlayed ?? 0),
      cover: entry.cover ? assetUrl(entry.cover) : prev?.cover || headerUrl(entry.id),
      link: entry.link || prev?.link || storeUrl(entry.id),
    })
  }

  for (const game of byId.values()) {
    const name = steamManual.names?.[game.id]
    if (name)
      game.name = name
  }

  const hiddenKeys = new Set(
    (steamManual.hidden ?? []).map(value => String(value).trim().toLowerCase()),
  )
  const isHidden = (game: SteamGame) =>
    hiddenKeys.has(String(game.id)) || hiddenKeys.has(game.name.trim().toLowerCase())

  return [...byId.values()]
    .filter(game => !isHidden(game))
    .sort((a, b) => b.timeLastPlayed - a.timeLastPlayed)
}

const games = mergeGames(snapshot as SteamSnapshot, localLibrary as PlayniteLibrary)

export function getSteamGames(): SteamGame[] {
  return games
}

export function getSteamUser(): SteamUser | undefined {
  return (snapshot as SteamSnapshot).user
}

/** 只保留真的玩过的，按最近一次游玩倒序 */
export function playedGames(list: SteamGame[]) {
  return [...list]
    .filter(game => game.playtimeForever > 10)
    .sort((a, b) => b.timeLastPlayed - a.timeLastPlayed)
}

/** 十小时以上取整，短的保留一位小数 */
export function formatHours(minutes: number) {
  const hours = minutes / 60
  return hours >= 10 ? String(Math.round(hours)) : hours.toFixed(1)
}

/** 带单位的时长 */
export function formatPlaytime(minutes: number) {
  return `${formatHours(minutes)} 小时`
}
