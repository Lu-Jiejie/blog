import type { Ref } from 'vue'
import { useStorage } from '@vueuse/core'
import { computed, ref } from 'vue'

const jsonSerializer = {
  read: (v: any) => v ? JSON.parse(v) : null,
  write: (v: any) => JSON.stringify(v),
}

interface StorageWithExpire<T> {
  value: T
  expireAt: number
}

/** 带过期时间的 localStorage：读的时候过期的直接清掉 */
export function useExpireStorage<T>(
  key: string,
  expireTime: number = 1000 * 60 * 60,
) {
  const storage = useStorage<StorageWithExpire<T> | null>(
    key,
    null,
    undefined,
    { serializer: jsonSerializer },
  )

  const innerValue = ref<T | null>(null) as Ref<T | null>

  const loadStorage = () => {
    if (storage.value) {
      if (Date.now() < storage.value.expireAt) {
        innerValue.value = storage.value.value
      }
      else {
        // Storage expired
        storage.value = null
        innerValue.value = null
      }
    }
    else {
      innerValue.value = null
    }
  }
  loadStorage()

  const updateStorage = (newValue: T) => {
    storage.value = {
      value: newValue,
      expireAt: Date.now() + expireTime,
    }
    innerValue.value = newValue
  }

  return computed({
    get: () => innerValue.value,
    set: (newValue: T) => {
      updateStorage(newValue)
    },
  })
}

/** 按 UTC 日期失效：换天就丢弃，除非正处在零点的宽限期内 */
export function useStorageByUTC<T>(
  key: string,
  waitMinutes: number = 5,
) {
  interface StorageWithDate {
    value: T
    dateUTC: string
  }
  const storage = useStorage<StorageWithDate | null>(
    key,
    null,
    undefined,
    { serializer: jsonSerializer },
  )

  const innerValue = ref<T | null>(null) as Ref<T | null>

  const getCurrentUTCDate = () => new Date().toISOString().slice(0, 10)
  const getCurrentUTCTime = () => {
    const now = new Date()
    return { hour: now.getUTCHours(), minute: now.getUTCMinutes() }
  }

  const loadStorage = () => {
    if (storage.value) {
      const currentDate = getCurrentUTCDate()
      const { hour, minute } = getCurrentUTCTime()
      if (storage.value.dateUTC !== currentDate) {
        if (hour === 0 && minute < waitMinutes) {
          innerValue.value = storage.value.value
        }
        else {
          storage.value = null
          innerValue.value = null
        }
      }
      else {
        innerValue.value = storage.value.value
      }
    }
    else {
      innerValue.value = null
    }
  }
  loadStorage()

  const updateStorage = (newValue: T) => {
    storage.value = {
      value: newValue,
      dateUTC: getCurrentUTCDate(),
    }
    innerValue.value = newValue
  }

  return computed({
    get: () => innerValue.value,
    set: (newValue: T) => {
      updateStorage(newValue)
    },
  })
}
