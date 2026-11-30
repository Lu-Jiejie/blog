import fs from 'fs-extra'

// _redirects / _headers 是 CF Pages 与 Netlify 通用的静态声明文件，两边读同一份
async function copyDeployFiles() {
  await fs.copy('_dist_redirects', 'dist/_redirects', { overwrite: true })
  await fs.copy('_dist_headers', 'dist/_headers', { overwrite: true })
}

copyDeployFiles()
