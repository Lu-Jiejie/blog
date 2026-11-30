import { fileURLToPath } from 'node:url'
import fs from 'fs-extra'

// headers / redirects 是 Cloudflare Pages 认的静态声明文件（资源缓存头 + 深链接兜底）
const source = (name: string) => fileURLToPath(new URL(`../deploy/${name}`, import.meta.url))

async function copyDeployFiles() {
  await fs.copy(source('redirects'), 'dist/_redirects', { overwrite: true })
  await fs.copy(source('headers'), 'dist/_headers', { overwrite: true })
}

copyDeployFiles()
