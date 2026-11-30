import type { Collection, CollectionType } from '~/types'
import { collectionData } from '@data/manual/collection'

/** 分栏固定这四个，缺一个 ListCollection 的标签条就会少一个 */
const TYPES: CollectionType[] = ['anime', 'movie', 'book', 'game']

export function getCollection(): Collection {
  const collection = {} as Collection
  for (const type of TYPES)
    collection[type] = collectionData[type] ?? []
  return collection
}
