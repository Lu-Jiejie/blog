import fs from 'fs-extra'

// _redirects / _headers 是 Cloudflare Pages 运行的静态声明文件（深链接兜底 + 资源缓存头）
async function copyDeployFiles() {
  await fs.copy('_dist_redirects', 'dist/_redirects', { overwrite: true })
  await fs.copy('_dist_headers', 'dist/_headers', { overwrite: true })
}

copyDeployFiles()
