import { createServer } from 'node:http'
import { readFile } from 'node:fs/promises'
import { extname } from 'node:path'
import { marketServer } from './server.ts'

const market = marketServer(process.env.POCKET_DB)
const types = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css',
  '.js': 'text/javascript',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.webmanifest': 'application/manifest+json',
}
createServer((req, res) =>
  market(req, res, async () => {
    const route = req.url.split('?')[0]
    const path = route === '/privacy' ? '/privacy.html' : route
    const file =
      path === '/'
        ? '/index.html'
        : path === '/city/'
          ? '/city/index.html'
          : path
    if (
      !/^\/(index\.html|privacy\.html|favicon\.svg|bu\.svg|bu-(180|192|512)\.png|manifest\.webmanifest|sw\.js|city\/[a-z]+\.(html|js|css|png)|assets\/[\w.-]+\.(css|js|svg))$/.test(
        file,
      )
    ) {
      res.writeHead(404).end()
      return
    }
    try {
      const body = await readFile('dist' + file)
      res.writeHead(200, { 'Content-Type': types[extname(file)] }).end(body)
    } catch {
      res.writeHead(404).end()
    }
  }),
).listen(Number(process.env.PORT || 3000))
