import type { SteamGame, SteamUser } from '~/types'
import { fetchJson, fetchText, log, readJson, requireEnv, writeJson } from './shared'

const API = 'https://api.steampowered.com'
const ASSET_BASE = 'https://shared.akamai.steamstatic.com/store_item_assets'
const LOOKUP_LIMIT = 30

interface OwnedGames {
  response: {
    games?: {
      appid: number
      name: string
      playtime_forever: number
      rtime_last_played: number
    }[]
  }
}

interface PlayerSummaries {
  response: {
    players: {
      steamid: string
      personaname: string
      avatarfull: string
      timecreated: number
      lastlogoff: number
    }[]
  }
}

interface StoreItems {
  response: {
    store_items?: {
      appid: number
      assets?: { asset_url_format?: string, header?: string }
    }[]
  }
}

async function fetchUser(id: string, key: string): Promise<SteamUser> {
  const data = await fetchJson<PlayerSummaries>(
    `${API}/ISteamUser/GetPlayerSummaries/v0002/?key=${key}&steamids=${id}&format=json`,
  )
  const player = data.response.players[0]
  return {
    id: player.steamid,
    name: player.personaname,
    avatar: player.avatarfull,
    createdTime: player.timecreated,
    lastLogOffTime: player.lastlogoff,
  }
}

async function fetchOwnedGames(id: string, key: string) {
  const data = await fetchJson<OwnedGames>(
    `${API}/IPlayerService/GetOwnedGames/v0001/?key=${key}&steamid=${id}`
    + '&format=json&include_appinfo=true&include_played_free_games=true',
  )
  return data.response.games ?? []
}

// 新上架游戏的封面挪到了带 hash 的路径，旧的 /header.jpg 会 404，所以向 StoreBrowse 问真实文件名
async function fetchCovers(appIds: number[]): Promise<Record<number, string>> {
  const covers: Record<number, string> = {}
  for (let i = 0; i < appIds.length; i += 100) {
    const input = JSON.stringify({
      ids: appIds.slice(i, i + 100).map(appid => ({ appid })),
      context: { language: 'schinese', country_code: 'CN' },
      data_request: { include_assets: true },
    })
    try {
      const data = await fetchJson<StoreItems>(
        `${API}/IStoreBrowseService/GetItems/v1/?input_json=${encodeURIComponent(input)}`,
      )
      for (const item of data.response.store_items ?? []) {
        const { header, asset_url_format: format } = item.assets ?? {}
        if (header && format) {
          covers[item.appid] = `${ASSET_BASE}/${format.replace(/\$\{FILENAME\}/, header)}`
        }
      }
    }
    catch (error) {
      log('steam', `封面批次 ${i / 100} 失败：${(error as Error).message}`)
    }
  }
  return covers
}

async function fetchStoreTitle(appid: number): Promise<string | undefined> {
  try {
    const html = await fetchText(`https://store.steampowered.com/app/${appid}/?l=schinese`, {
      headers: { 'Accept-Language': 'zh-CN,zh;q=0.9' },
    })

    const marker = html.indexOf('id="appHubAppName"')
    if (marker !== -1) {
      const rest = html.slice(html.indexOf('>', marker) + 1)
      const name = rest.slice(0, rest.indexOf('<')).trim()
      if (name) {
        return name
      }
    }

    const title = html.match(/<title>([^<]*)<\/title>/)?.[1]?.trim()
    return title?.startsWith('Steam 上的 ') ? title.slice('Steam 上的 '.length) : undefined
  }
  catch {
    return undefined
  }
}

/** 商店页中文名抓起来慢，只补新出现的 appid，且每次限流 */
async function resolveTitles(
  appIds: number[],
  cache: Map<number, string>,
): Promise<Map<number, string>> {
  const missing = appIds.filter(id => !cache.has(id)).slice(0, LOOKUP_LIMIT)
  for (const appid of missing) {
    const title = await fetchStoreTitle(appid)
    if (title) {
      cache.set(appid, title)
    }
  }
  return cache
}

export async function syncSteam(): Promise<void> {
  const id = requireEnv('STEAM_ID')
  const key = requireEnv('STEAM_KEY')

  const previous = await readJson<{ games?: { id: number, name: string }[] }>('data/snapshots/steam.json')
  const cachedTitles = new Map<number, string>(
    (previous?.games ?? []).map(game => [game.id, game.name]),
  )

  const [user, owned] = await Promise.all([fetchUser(id, key), fetchOwnedGames(id, key)])
  const appIds = owned.map(game => game.appid)
  const [covers, titles] = await Promise.all([
    fetchCovers(appIds),
    resolveTitles(appIds, cachedTitles),
  ])

  const games: SteamGame[] = owned.map((game) => {
    return {
      id: game.appid,
      name: titles.get(game.appid) ?? game.name,
      playtimeForever: game.playtime_forever,
      timeLastPlayed: game.rtime_last_played,
      // 老游戏在 StoreBrowse 里查不到，退回旧路径，多数仍然有效
      cover: covers[game.appid] ?? `https://cdn.cloudflare.steamstatic.com/steam/apps/${game.appid}/header.jpg`,
      link: `https://store.steampowered.com/app/${game.appid}`,
    }
  })

  const changed = await writeJson('data/snapshots/steam.json', {
    syncedAt: new Date().toISOString(),
    user,
    games: games.sort((a, b) => b.timeLastPlayed - a.timeLastPlayed),
  })
  log('steam', `${games.length} 款游戏${changed ? '，已更新' : '，无变化'}`)
}
