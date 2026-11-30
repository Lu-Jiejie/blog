import type { SteamGame, SteamUser } from '~/types'
import steam from 'virtual:steam'

/** Steam 库数据在仓库里（data/steam/），构建时合成进页面，运行时不发请求 */
export function getSteamGames(): SteamGame[] {
  return steam.games
}

export function getSteamUser(): SteamUser | undefined {
  return steam.user
}

/** 只保留真的玩过的，按最近一次游玩倒序 */
export function playedGames(games: SteamGame[]) {
  return [...games]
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
