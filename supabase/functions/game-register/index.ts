// Public signup only. Supabase Auth handles password storage and all subsequent logins.
const headers = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers':
    'authorization, apikey, content-type, x-client-info',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Cache-Control': 'no-store',
}
Deno.serve(async (req: Request) => {
  const reply = (status: number, body: object = {}) =>
    Response.json(body, { status, headers })
  if (req.method === 'OPTIONS') return reply(200)
  if (req.method !== 'POST') return reply(405)
  try {
    const { password, device, age14 } = await req.json().catch(() => ({}))
    if (
      age14 !== true ||
      typeof device !== 'string' ||
      !/^[0-9a-f-]{36}$/i.test(device) ||
      typeof password !== 'string' ||
      password.trim().length < 10 ||
      new TextEncoder().encode(password).length > 72
    )
      return reply(400)
    const url = Deno.env.get('SUPABASE_URL')!
    const key = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
    const ip = req.headers.get('cf-connecting-ip')?.trim()
    if (!ip || !/^[0-9a-f:.]+$/i.test(ip)) return reply(503)
    const fingerprint = async (value: string) => {
      const hash = await crypto.subtle.digest(
        'SHA-256', new TextEncoder().encode(key + ':signup:' + value),
      )
      return Array.from(new Uint8Array(hash)).join('-')
    }
    const post = (path: string, data: object) =>
      fetch(url + path, {
        method: 'POST',
        headers: {
          apikey: key,
          Authorization: 'Bearer ' + key,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(data),
      })
    const limit = await post('/rest/v1/rpc/pocket_reserve_signup', {
      d: await fingerprint('device:' + device.toLowerCase()),
      ip: await fingerprint('ip:' + ip),
    })
    if (!limit.ok) return reply(503)
    const ticket = await limit.json()
    if (!ticket) return reply(429)
    const id = 'BU-' + crypto.randomUUID().slice(0, 18).toUpperCase()
    const user = await post('/auth/v1/admin/users', {
      email: id.toLowerCase() + '@players.invalid',
      password,
      email_confirm: true,
      app_metadata: { signup_ticket: ticket },
      user_metadata: { age14: true },
    })
    if (!user.ok) return reply(user.status === 422 ? 422 : 503)
    return reply(201, { id })
  } catch {
    return reply(503)
  }
})
