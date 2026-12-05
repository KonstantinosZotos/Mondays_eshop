import { reactRouter } from '@react-router/dev/vite'
import tailwindcss from '@tailwindcss/vite'
import { defineConfig } from 'vitest/config'

// https://vite.dev/config/
export default defineConfig({
  // React Router's plugin builds and pre-renders the pages; not loaded in tests.
  plugins: [tailwindcss(), !process.env.VITEST && reactRouter()],
  server: {
    port: 5175, // order app 5173, store portal 5174
    watch: { ignored: ['**/build/**'] }, // a production build doesn't reload the dev pages
    // During development the browser asks /api (live store status) and /media
    // (product photos) on the site's own address; Vite forwards them to Django.
    proxy: {
      '/api': 'http://localhost:8000',
      '/media': 'http://localhost:8000',
    },
  },
  test: {
    environment: 'jsdom',
    setupFiles: ['./src/test/setup.ts'],
  },
})
