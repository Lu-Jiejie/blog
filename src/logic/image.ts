/** 走 weserv 代理：顺带给图片带上 CORS 头，canvas 采样才不会污染 */
export function imgProxy(url: string, params?: string) {
  // 站内资源（本地封面等）不需要也没法走代理，原样返回
  if (!/^https?:\/\//.test(url))
    return url

  const cleanUrl = url.replace(/^https?:\/\//, '')
  return `https://images.weserv.nl/?url=${encodeURIComponent(cleanUrl)}${params ? `&${params}` : ''}`
}
