import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { runInNewContext } from 'node:vm'

test('standalone game has matching install icon sizes', () => {
  const manifest = JSON.parse(readFileSync('public/manifest.webmanifest', 'utf8'))
  assert.equal(manifest.display, 'standalone')
  assert.equal(manifest.start_url, '/')
  for (const size of [192, 512]) {
    const icon = manifest.icons.find(i => i.sizes === size + 'x' + size && !i.purpose)
    const png = readFileSync('public' + icon.src)
    assert.equal(png.readUInt32BE(16), size)
    assert.equal(png.readUInt32BE(20), size)
  }
})

test('offline page only handles game navigation, never API or auth requests', async () => {
  const origin = 'https://game.example'
  const handlers = {}
  runInNewContext(readFileSync('public/sw.js', 'utf8'), {
    self: { location: { origin }, addEventListener: (name, fn) => { handlers[name] = fn } },
    URL, Response, fetch: () => Promise.reject(Error('offline')),
  })
  function visit(url, mode = 'navigate', method = 'GET') {
    let response
    handlers.fetch({ request: { url, mode, method }, respondWith: r => { response = r } })
    return response
  }
  assert.equal(visit(origin + '/api/market'), undefined)
  assert.equal(visit('https://auth.example/'), undefined)
  assert.equal(visit(origin + '/', 'cors'), undefined)
  assert.equal(visit(origin + '/', 'navigate', 'POST'), undefined)
  const offline = await visit(origin + '/?code=private')
  assert.equal(offline.headers.get('Cache-Control'), 'no-store')
  const html = await offline.text()
  assert.match(html, /다시 시도/)
  assert.doesNotMatch(html, /private/)
})
