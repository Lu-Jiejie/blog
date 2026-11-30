const WEEKDAYS = ['星期日', '星期一', '星期二', '星期三', '星期四', '星期五', '星期六']

/**
 * 封面这类资源现在就放在本站 `public/` 下（豆瓣有防盗链，必须同源直出），
 * 所以只要把相对路径补成根路径；外链原样返回。
 */
export function thinkingAssetUrl(path: string): string {
  if (/^https?:\/\//.test(path))
    return path
  return `/${path.replace(/^\/+/, '')}`
}

/**
 * 时间戳自带 +08:00，直接切字符串，不经过本机时区换算；
 * 星期用 UTC 构造同一组年月日算，避免本机时区把日期挪走。
 * 只有写了时刻（`20:10`）才显示时分，没写就只显示日期。
 */
export function formatEntryTime(timestamp: string, time?: string): string {
  const year = Number(timestamp.slice(0, 4))
  const month = Number(timestamp.slice(5, 7))
  const day = Number(timestamp.slice(8, 10))
  const weekday = WEEKDAYS[new Date(Date.UTC(year, month - 1, day)).getUTCDay()]
  const date = `${year}年${month}月${day}日 ${weekday}`
  return time ? `${date} ${time}` : date
}
