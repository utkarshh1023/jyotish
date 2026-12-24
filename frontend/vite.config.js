import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: { proxy: { '/api': process.env.BACKEND_URL || 'http://localhost:8080' } },
  preview: { proxy: { '/api': process.env.BACKEND_URL || 'http://localhost:8080' } },
  build: { chunkSizeWarningLimit: 950 },
  test: { environment: 'jsdom', globals: true, setupFiles: './src/test-setup.js' },
})
