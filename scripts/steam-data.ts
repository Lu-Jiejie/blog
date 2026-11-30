import type { SteamGame, SteamUser } from '../src/types'
import fs from 'node:fs'
import path from 'node:path'

/** 起过 Steam 快捷方式的 appid 从 2³¹ 起，真实商店 appid 永远小于它 */
const SHORTCUT_LIMIT = 2147483648

export interface SteamData {
  syncedAt?: string
  user?: SteamUser
  games: SteamGame[]
}

interface ManualEntry {
  id: number
  kind?: 'shortcut'
  name?: string
  playtime?: number
  lastPlayed?: number
  cover?: string
  link?: string
}

interface ManualFile {
  names?: Record<string, string>
  entries?: ManualEntry[]
  hidden?: number[]
}

function storeUrl(id: number) {
  return `https://store.steampowered.com/app/${id}`
}

/** 站内封面写成仓库相对路径，外链原样返回 */
function assetUrl(file: string) {
  return /^https?:\/\//.test(file) ? file : `/${file.replace(/^\/+/, '')}`
}

function readJson<T>(file: string, fallback: T): T {
  try {
    return JSON.parse(fs.readFileSync(file, 'utf-8')) as T
  }
  catch {
    return fallback
  }
}

/**
 * 三层合成：api.json（机器抓的 Steam 官方数据）→ manual.json（人写的补录与覆盖）
 * → hidden 过滤。manual 里的条目只在 api 没有该 id 时新增，有则补齐缺失字段。
 */
export function loadSteamData(root: string): SteamData {
  const api = readJson<{ syncedAt?: string, user?: SteamUser, games: SteamGame[] }>(
    path.join(root, 'data/steam/api.json'),
    { games: [] },
  )
  const manual = readJson<ManualFile>(path.join(root, 'data/steam/manual.json'), {})

  const byId = new Map<number, SteamGame>()
  for (const game of api.games)
    byId.set(game.id, { ...game, link: game.link || storeUrl(game.id) })

  for (const entry of manual.entries ?? []) {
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

  // 中文名覆盖对两侧都生效
  for (const game of byId.values()) {
    const name = manual.names?.[game.id]
    if (name)
      game.name = name
  }

  const hidden = new Set(manual.hidden ?? [])
  const games = [...byId.values()]
    .filter(game => !hidden.has(game.id))
    .sort((a, b) => b.timeLastPlayed - a.timeLastPlayed)

  return { syncedAt: api.syncedAt, user: api.user, games }
}
