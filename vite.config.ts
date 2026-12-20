import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import { marketServer } from './server.ts'

export default defineConfig({
  server: {
    fs: {
      deny: [
        '.env',
        '.env.*',
        '*.{crt,pem}',
        '**/.git/**',
        '**/pocket.db.local*',
      ],
    },
  },
  plugins: [
    react(),
    {
      name: 'pocket-market',
      configureServer(server) {
        server.middlewares.use(marketServer())
      },
      configurePreviewServer(server) {
        server.middlewares.use(marketServer())
      },
    },
  ],
})
