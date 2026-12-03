import type { SteamGame, SteamSnapshot, SteamUser } from '~/types'
import { steamManual } from '@data/manual/steam'
import snapshot from 'virtual:steam'

/** 起过 Steam 快捷方式的 appid 从 2³¹ 起，真实商店 appid 永远小于它 */
const SHORTCUT_LIMIT = 2147483648

function storeUrl(id: number) {
  return `https://store.steampowered.com/app/${id}`
}

/** 站内封面写成仓库相对路径，外链原样返回 */
function assetUrl(file: string) {
  return /^https?:\/\//.test(file) ? file : `/${file.replace(/^\/+/, '')}`
}

/**
 * 两层合成：抓取快照（data/snapshots/steam.json）→ 人写的补录与覆盖
 * （data/manual/steam.ts）→ hidden 过滤。补录只在快照没有该 id 时新增，有则补齐缺失字段。
 */
function mergeGames(api: SteamSnapshot): SteamGame[] {
  const byId = new Map<number, SteamGame>()
  for (const game of api.games)
    byId.set(game.id, { ...game, link: game.link || storeUrl(game.id) })

  for (const entry of steamManual.entries ?? []) {
    const prev = byId.get(entry.id)
    byId.set(entry.id, {
      id: entry.id,
      kind: entry.kind ?? (entry.id >= SHORTCUT_LIMIT ? 'shortcut' : 'steam'),
      name: entry.name ?? prev?.name ?? `未知游戏 (${entry.id})`,
      playtimeForever: entry.playtime ?? prev?.playtimeForever ?? 0,
      timeLastPlayed: entry.lastPlayed ?? prev?.timeLastPlayed ?? 0,
      icon: entry.cover ? assetUrl(entry.cover) : prev?.icon ?? '',
      link: entry.link ?? prev?.link ?? storeUrl(entry.id),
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

const games = mergeGames(snapshot as SteamSnapshot)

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
