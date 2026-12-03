import { existsSync, readFileSync } from 'node:fs'
import fs from 'node:fs/promises'
import process from 'node:process'
import { createLogger } from '../shared/log'

const TIMEOUT = 20_000
const RETRIES = 2

/** 本地跑的时候读 .env，CI 里直接用仓库 Secrets，已有的环境变量优先 */
export function loadEnvFile(file = '.env') {
  if (!existsSync(file)) {
    return
  }
  for (const line of readFileSync(file, 'utf-8').split(/\r?\n/)) {
    const separator = line.indexOf('=')
    if (separator <= 0) {
      continue
    }
    const key = line.slice(0, separator).trim()
    if (!key || process.env[key] !== undefined) {
      continue
    }
    process.env[key] = line.slice(separator + 1).trim().replace(/^(['"])(.*)\1$/, '$2')
  }
}

export function requireEnv(name: string): string {
  const value = process.env[name]
  if (!value) {
    throw new Error(`${name} is not set`)
  }
  return value
}

export async function readJson<T>(file: string): Promise<T | undefined> {
  try {
    return JSON.parse(await fs.readFile(file, 'utf-8')) as T
  }
  catch {
    return undefined
  }
}

/**
 * 只写有变化的内容：快照每天跑一次，内容没变就不落盘，
 * 否则每天都会多一个只改了 syncedAt 的提交。
 */
export async function writeJson(file: string, data: unknown): Promise<boolean> {
  const previous = await readJson<unknown>(file)
  if (previous !== undefined && same(payload(previous), payload(data))) {
    return false
  }

  await fs.mkdir(file.slice(0, file.lastIndexOf('/')), { recursive: true })
  await fs.writeFile(file, `${JSON.stringify(data, null, 2)}\n`, 'utf-8')
  return true
}

function payload(data: unknown) {
  if (data === null || typeof data !== 'object' || Array.isArray(data)) {
    return data
  }
  const { syncedAt: _, ...rest } = data as Record<string, unknown>
  return rest
}

function same(a: unknown, b: unknown): boolean {
  return JSON.stringify(a) === JSON.stringify(b)
}

export async function fetchText(url: string, init: RequestInit = {}, attempt = 0): Promise<string> {
  try {
    const response = await fetch(url, { ...init, signal: AbortSignal.timeout(TIMEOUT) })
    if (!response.ok) {
      throw new Error(`HTTP ${response.status}`)
    }
    return await response.text()
  }
  catch (error) {
    if (attempt < RETRIES) {
      return fetchText(url, init, attempt + 1)
    }
    throw error
  }
}

export async function fetchJson<T>(url: string, init: RequestInit = {}): Promise<T> {
  const headers = new Headers(init.headers)
  if (!headers.has('Accept')) {
    headers.set('Accept', 'application/json')
  }
  return JSON.parse(await fetchText(url, { ...init, headers })) as T
}

const loggers = new Map<string, ReturnType<typeof createLogger>>()

/** 各数据源共用输出格式，[标签] 对齐，几行摞在一起也好扫 */
export function log(scope: string, message: string) {
  let logger = loggers.get(scope)
  if (!logger) {
    logger = createLogger(scope)
    loggers.set(scope, logger)
  }
  logger.info(message)
}
