import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vitest/config'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: {
    port: 5173,
    // During development, forward API requests, login and uploaded images to Django.
    // The browser then sees one origin (localhost:5173), so no CORS setup is needed.
    proxy: {
      '/api': 'http://localhost:8000',
      '/_allauth': 'http://localhost:8000', // login, signup, password reset
      '/media': 'http://localhost:8000',
    },
  },
  build: {
    rolldownOptions: {
      output: {
        // Libraries go in their own file: it rarely changes, so returning
        // visitors keep it cached when only our code is updated.
        advancedChunks: { groups: [{ name: 'vendor', test: /node_modules/ }] },
      },
    },
  },
  test: {
    environment: 'jsdom', // a simulated browser, so components can render in tests
    setupFiles: ['./src/test/setup.ts'],
  },
})
