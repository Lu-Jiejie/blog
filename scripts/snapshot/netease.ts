import type { NeteaseSong } from '~/types'
import { fetchJson, log, requireEnv, writeJson } from './shared'

interface PlaylistDetail {
  playlist: {
    tracks: {
      id: number
      name: string
      ar: { name: string }[]
      al: { name: string, picUrl: string }
    }[]
  }
}

export async function syncNetease(): Promise<void> {
  const favoriteId = requireEnv('NETEASE_FAVORITE_ID')

  const data = await fetchJson<PlaylistDetail>('https://music.163.com/api/v3/playlist/detail', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/x-www-form-urlencoded',
      'Referer': 'https://music.163.com/',
      'User-Agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko)'
        + ' Chrome/120.0.0.0 Safari/537.36',
    },
    body: `id=${favoriteId}&n=1000&s=8`,
  })

  const songs: NeteaseSong[] = (data.playlist?.tracks ?? []).map(song => ({
    name: song.name,
    artist: song.ar.map(artist => artist.name).join('/'),
    album: song.al.name,
    // 图床子域每次请求在 p1/p2/p3 之间轮换，统一成 p1 免得每天都有假变更
    pic: song.al.picUrl.replace(/^https?:\/\/p\d\.music\.126\.net\//, 'https://p1.music.126.net/'),
    id: song.id,
    url: `https://music.163.com/#/song?id=${song.id}`,
    score: 0,
  }))

  const changed = await writeJson('data/snapshots/netease.json', songs)
  log('netease', `${songs.length} 首红心${changed ? '，已更新' : '，无变化'}`)
}
