import type { Collection, CollectionType } from '~/types'
import raw from 'virtual:collection'

/** 分栏固定这四个，缺一个 ListCollection 的标签条就会少一个 */
const TYPES: CollectionType[] = ['anime', 'movie', 'book', 'game']

/** 收藏数据在仓库里（data/collection.json），构建时编译进页面，运行时不发请求 */
export function getCollection(): Collection {
  const collection = {} as Collection
  for (const type of TYPES)
    collection[type] = raw.groups[type] ?? []
  return collection
}
