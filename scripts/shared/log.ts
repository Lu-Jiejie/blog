/**
     脚本与 vite 插件共用一套输出：`[标签] 摘要 · 细节`。
    标签定宽，几行日志摞在一起时冒号对得齐，扫一眼就知道是哪一步在说话。
 */
import process from 'node:process'

const TAG_WIDTH = 14
const useColor = !!process.stdout.isTTY && !process.env.NO_COLOR

function dim(text: string) {
  return useColor ? `\x1B[2m${text}\x1B[0m` : text
}

export interface Logger {
  info: (message: string) => void
  warn: (message: string) => void
  error: (message: string) => void
  /** 计时器：调用后返回一个取耗时的函数 */
  timer: () => () => string
}

export function createLogger(tag: string): Logger {
  const label = dim(`[${tag.padEnd(TAG_WIDTH)}]`)
  return {
    info: message => console.log(`${label} ${message}`),
    warn: message => console.warn(`${label} ${dim('!')} ${message}`),
    error: message => console.error(`${label} ${message}`),
    timer() {
      const began = Date.now()
      return () => `${((Date.now() - began) / 1000).toFixed(1)}s`
    },
  }
}
