import type { BangumiAnime } from '~/types'
import watching from 'virtual:bangumi'

/** 在看的番剧：机器抓好的快照，data/bangumi.json */
export function getWatchingAnime(): BangumiAnime[] {
  return watching
}
