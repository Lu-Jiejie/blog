import type { NeteaseSong } from '~/types'
import favorite from 'virtual:netease'

/** 网易云红心收藏：机器抓好的快照，data/netease.json */
export function getFavoriteSongs(): NeteaseSong[] {
  return favorite
}
