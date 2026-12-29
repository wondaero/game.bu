import { spawnSync } from 'node:child_process'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import { marketServer } from './server.ts'

const revision =
  process.env.WORKERS_CI_COMMIT_SHA ||
  process.env.CF_PAGES_COMMIT_SHA ||
  spawnSync('git', ['rev-parse', 'HEAD'], { encoding: 'utf8' }).stdout?.trim()
const buildId = revision?.match(/^[a-f0-9]{7}/i)?.[0] ?? 'local'

export default defineConfig({
  build: { rollupOptions: { input: ["index.html", "privacy.html"] } },
  define: { 'import.meta.env.VITE_BUILD_ID': JSON.stringify(buildId) },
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
