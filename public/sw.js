// Never cache account redirects, game state or API responses.
self.addEventListener('activate', event => event.waitUntil(self.clients.claim()))
self.addEventListener('fetch', event => {
  const request = event.request
  if (request.method !== 'GET' || request.mode !== 'navigate') return
  const url = new URL(request.url)
  if (url.origin !== self.location.origin || !['/', '/index.html'].includes(url.pathname)) return
  event.respondWith(fetch(request).catch(() => new Response(`<!doctype html>
<html lang="ko"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>부 · 오프라인</title>
<style>body{background:#faf8ef;color:#242738;font:16px system-ui;text-align:center;padding:20vh 1rem}button{font:inherit;background:#ffda52;border:2px solid;border-radius:12px;padding:12px 24px}</style>
<h1>인터넷 연결이 필요해요</h1><p>연결을 확인한 뒤 게임을 다시 열어 주세요.</p>
<button onclick="location.reload()">다시 시도</button></html>`,
    { headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' } }
  )))
})
