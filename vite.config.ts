import { defineConfig } from 'vite'

export default defineConfig({
  build: {
    rolldownOptions: {
      input: { capture: 'index.html', dashboard: 'dashboard/index.html' },
    },
  },
})
