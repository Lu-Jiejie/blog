import { fileURLToPath } from 'node:url'
import fs from 'fs-extra'

const fonts = fileURLToPath(new URL('../../public/assets/fonts', import.meta.url))

async function copyFonts() {
  await fs.copy(fonts, 'dist/assets/fonts', { overwrite: true })
}

copyFonts()
