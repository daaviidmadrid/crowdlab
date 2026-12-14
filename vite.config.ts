import { fileURLToPath } from 'node:url'
import { defineConfig } from 'vite'

export default defineConfig({
  root: 'src',
  envDir: '..',
  build: {
    outDir: '../dist',
    emptyOutDir: true,
    rolldownOptions: {
      input: {
        capture: fileURLToPath(new URL('./src/index.html', import.meta.url)),
        dashboard: fileURLToPath(new URL('./src/dashboard/index.html', import.meta.url)),
      },
    },
  },
})
