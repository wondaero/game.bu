import { DatabaseSync } from 'node:sqlite'
import { randomUUID } from 'node:crypto'
import type { IncomingMessage, ServerResponse } from 'node:http'
import { capacities, offer, type Offer } from './src/market.ts'

export function marketServer(path = 'pocket.db.local') {
  const db = new DatabaseSync(path)
  db.exec(`CREATE TABLE IF NOT EXISTS listings(lane INTEGER PRIMARY KEY, data TEXT, expires INTEGER);
 CREATE TABLE IF NOT EXISTS claims(id TEXT, player TEXT, PRIMARY KEY(id,player));`)
  const read = db.prepare('SELECT data,expires FROM listings WHERE lane=?')
  const write = db.prepare('INSERT OR REPLACE INTO listings VALUES(?,?,?)')
  const count = db.prepare(
    'SELECT count(*) AS taken, max(player=?) AS joined FROM claims WHERE id=?',
  )
  const claim = db.prepare('INSERT INTO claims VALUES(?,?)')
  return (req: IncomingMessage, res: ServerResponse, next: () => void) => {
    const url = req.url ?? ''
    if (!url.startsWith('/api/market')) return next()
    res.setHeader('Content-Type', 'application/json')
    res.setHeader('Cache-Control', 'no-store')
    const cookie = req.headers.cookie?.match(
      /(?:^|; *)pocketId=([a-f0-9-]{36})(?:;|$)/,
    )?.[1]
    const player = cookie ?? randomUUID()
    if (!cookie)
      res.setHeader(
        'Set-Cookie',
        `pocketId=${player}; HttpOnly; SameSite=Strict; Path=/; Max-Age=31536000`,
      )
    const post = req.method === 'POST'
    if (post && (!cookie || req.headers['x-pocket'] !== 'join')) {
      res.writeHead(403).end('{}')
      return
    }
    const now = Date.now()
    const expires = (Math.floor(now / 7200000) + 1) * 7200000
    let accepted = false
    db.exec('BEGIN IMMEDIATE')
    try {
      const items = capacities.map((_, lane) => {
        const row = read.get(lane)
        function replace() {
          if (row) {
            const old: Offer = JSON.parse(String(row.data))
            db.prepare('DELETE FROM claims WHERE id=?').run(old.key)
          }
          const item = offer(lane, randomUUID())
          write.run(lane, JSON.stringify(item), expires)
          return item
        }
        if (!row || Number(row.expires) <= now) return replace()
        const item: Offer = JSON.parse(String(row.data))
        const status = count.get(player, item.key)!
        item.taken = Number(status.taken)
        item.joined = !!status.joined
        if (
          post &&
          url === '/api/market/' + item.key &&
          !item.joined &&
          (!item.capacity || item.taken < item.capacity)
        ) {
          claim.run(item.key, player)
          accepted = true
          item.joined = true
          if (++item.taken === item.capacity) return replace()
        }
        return item
      })
      db.exec('COMMIT')
      res
        .writeHead(post && !accepted ? 409 : 200)
        .end(JSON.stringify({ items, expires }))
    } catch (e) {
      db.exec('ROLLBACK')
      console.error(e)
      res.writeHead(500).end('{}')
    }
  }
}
