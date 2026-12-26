import { createHash } from 'node:crypto'
import { readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { defineConfig, type Plugin } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { fileURLToPath, URL } from 'node:url'

/** Tells the service worker which files make up this build, so it can keep all of them for offline use. */
function offlineCopy(): Plugin {
  return {
    name: 'offline-copy',
    apply: 'build',
    writeBundle({ dir }, bundle) {
      const files = Object.keys(bundle).filter((f) => f.startsWith('assets/') && !f.endsWith('.map')).sort().map((f) => `/${f}`)
      const path = join(dir!, 'sw.js')
      const sw = readFileSync(path, 'utf8')
      if (!sw.includes('__VERSION__') || !sw.includes("['__FILES__']")) throw new Error('sw.js has no place for the file list')
      const version = createHash('sha256').update(files.join('\n')).update(readFileSync(join(dir!, 'index.html'))).update(sw).digest('hex').slice(0, 12)
      writeFileSync(path, sw.replace('__VERSION__', version).replace("['__FILES__']", JSON.stringify(files)))
    },
  }
}

export default defineConfig({
  plugins: [react(), tailwindcss(), offlineCopy()],
  resolve: {
    alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) },
  },
  server: { port: 5173 },
})
