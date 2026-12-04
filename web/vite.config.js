import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// In development the API runs on :4000 and Vite forwards /api and /uploads to
// it, so the code always uses relative URLs. In production Express serves the
// built site from the same origin.
export default defineConfig({
  plugins: [react()],
  server: {
    host: true,
    proxy: {
      '/api': 'http://localhost:4000',
      '/uploads': 'http://localhost:4000',
    },
  },
})
