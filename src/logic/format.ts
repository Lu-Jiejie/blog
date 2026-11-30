import dayjs from 'dayjs'

export function formatDate(d: string | number | Date, onlyDate = true) {
  const date = dayjs(d)
  if (onlyDate || date.year() === dayjs().year()) {
    return date.format('MM-DD')
  }
  return date.format('YYYY-MM-DD')
}

/** 今年省略年份，避免满屏重复当前的年 */
export function formatLocaleDate(d: string | number | Date) {
  const date = dayjs(d)
  return date.year() === dayjs().year() ? date.format('M月D日') : date.format('YYYY年M月D日')
}

/** 从一个字符串稳定地生成一个颜色，用于给没有配色的话题/标签上色 */
export function getHSLAForStr(str: string, alpha: number = 1) {
  let hash = 0
  for (let i = 0; i < str.length; i++) {
    hash = str.charCodeAt(i) + ((hash << 5) - hash)
  }

  const h = Math.abs(hash) % 360
  const s = 80 + (Math.abs(hash) % 20)
  const l = 50 + (Math.abs(hash) % 20)

  return `hsla(${h}, ${s}%, ${l}%, ${alpha})`
}
