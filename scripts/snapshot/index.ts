import process from 'node:process'
import { syncBangumi } from './bangumi'
import { syncGithub } from './github'
import { syncNetease } from './netease'
import { loadEnvFile, log } from './shared'
import { syncSteam } from './steam'

const TASKS: Record<string, () => Promise<void>> = {
  steam: syncSteam,
  bangumi: syncBangumi,
  github: syncGithub,
  netease: syncNetease,
}

async function main() {
  loadEnvFile()

  const only = process.argv.find(arg => arg.startsWith('--only='))?.slice('--only='.length)
  const names = only ? only.split(',').map(name => name.trim()) : Object.keys(TASKS)

  const unknown = names.filter(name => !TASKS[name])
  if (unknown.length > 0) {
    throw new Error(`unknown task: ${unknown.join(', ')}（可选：${Object.keys(TASKS).join(' / ')}）`)
  }

  const failed: string[] = []
  for (const name of names) {
    try {
      await TASKS[name]()
    }
    catch (error) {
      // 单个源失败不影响其它源落盘，但退出码要能反映出来
      failed.push(name)
      log(name, `失败：${(error as Error).message}`)
    }
  }

  if (failed.length > 0) {
    process.exitCode = 1
  }
}

main().catch((error) => {
  console.error(error)
  process.exit(1)
})
