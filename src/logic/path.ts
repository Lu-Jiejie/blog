/** 支持 "/*" 通配与 "!" 排除的简易路径匹配，导航高亮用 */
export function matchPatterns(patterns: string[] | string, path: string): boolean {
  let matched = false
  if (typeof patterns === 'string')
    patterns = [patterns]
  if (!patterns || patterns.length === 0)
    return false
  for (const pattern of patterns) {
    if (pattern.startsWith('!')) {
      const pat = pattern.slice(1, -2)
      if (pattern.endsWith('/*')) {
        if (path === pat || path.startsWith(`${pat}/`))
          return false
      }
      else {
        if (path === pattern.slice(1))
          return false
      }
    }
    else if (pattern.endsWith('/*')) {
      const pat = pattern.slice(0, -2)
      if (path === pat || path.startsWith(`${pat}/`))
        matched = true
    }
    else {
      if (path === pattern)
        matched = true
    }
  }
  return matched
}
