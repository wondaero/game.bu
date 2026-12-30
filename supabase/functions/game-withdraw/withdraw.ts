export async function withdraw(req: Request, url: string, key: string, send = fetch) {
  const headers = {
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Headers': 'authorization, apikey, content-type, x-client-info',
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Cache-Control': 'no-store',
  }
  const reply = (status: number) => Response.json({ deleted: status === 200 }, { status, headers })
  if (req.method === 'OPTIONS') return new Response(null, { headers })
  if (req.method !== 'POST') return reply(405)
  const authorization = req.headers.get('authorization')
  if (!authorization || !/^Bearer \S+$/i.test(authorization)) return reply(401)
  try {
    const body = await req.json().catch(() => null)
    if (body?.confirm !== true) return reply(400)
    const auth = url + '/auth/v1'
    const check = await send(auth + '/user', {
      headers: { apikey: key, authorization }, redirect: 'error',
    })
    if (!check.ok) return reply(401)
    const { id } = await check.json()
    if (typeof id !== 'string' || !/^[a-f0-9-]{36}$/i.test(id) || body.expected !== id)
      return reply(403)
    const result = await send(auth + '/admin/users/' + id, {
      method: 'DELETE', redirect: 'error',
      headers: { apikey: key, authorization: 'Bearer ' + key, 'Content-Type': 'application/json' },
      body: JSON.stringify({ should_soft_delete: false }),
    })
    return reply(result.ok ? 200 : 502)
  } catch {
    return reply(502)
  }
}
