import react from '@vitejs/plugin-react'
import { defineConfig } from 'electron-vite'
import { resolve } from 'node:path'

const at = (p: string) => resolve(import.meta.dirname, p)

export default defineConfig({
  main: { build: { rollupOptions: { input: { index: at('src/main/index.ts') } } } },
  preload: { build: { rollupOptions: { input: { companion: at('src/preload/companion.ts') } } } },
  renderer: {
    root: at('src/renderer'),
    plugins: [react()],
    build: { rollupOptions: { input: { companion: at('src/renderer/companion/index.html') } } }
  }
})
