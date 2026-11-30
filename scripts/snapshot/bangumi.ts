import type { BangumiAnime } from '~/types'
import process from 'node:process'
import { fetchJson, log, requireEnv, writeJson } from './shared'

interface Collection {
  type: number
  updated_at: string
  subject: {
    id: number
    date: string
    name: string
    name_cn: string
    short_summary: string
    images: { common: string }
    tags: { name: string, count: number }[]
  }
}

const WATCHING = 3

export async function syncBangumi(): Promise<void> {
  const id = requireEnv('BANGUMI_ID')
  // bgm 要求带能识别身份的 UA，否则 403
  const userAgent = process.env.BANGUMI_USER_AGENT || 'lu-jiejie/blog'

  const data = await fetchJson<{ data: Collection[] }>(
    `https://api.bgm.tv/v0/users/${id}/collections?subject_type=2`,
    { headers: { 'User-Agent': userAgent } },
  )

  const watching: BangumiAnime[] = data.data
    .filter(item => item.type === WATCHING)
    .map(item => ({
      id: item.subject.id,
      date: item.subject.date,
      name: item.subject.name,
      name_cn: item.subject.name_cn,
      summary: item.subject.short_summary.replace(/[\u3000\u00A0]/g, ' '),
      tags: item.subject.tags.map(tag => ({ name: tag.name, count: tag.count })),
      pic: item.subject.images.common,
      updated_at: item.updated_at,
    }))

  const changed = await writeJson('data/snapshots/bangumi.json', watching)
  log('bangumi', `${watching.length} 部在追${changed ? '，已更新' : '，无变化'}`)
}
