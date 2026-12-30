import test from 'node:test'
import assert from 'node:assert/strict'
import { withdraw } from '../supabase/functions/game-withdraw/withdraw.ts'

const id = '11111111-1111-4111-8111-111111111111'
const base = 'https://auth.invalid'
async function attempt({ expected = id, confirm = true, token = 'Bearer test', auth = 200, deletion = 200 } = {}) {
  const calls = []
  const request = new Request(base, {
    method: 'POST', headers: { authorization: token },
    body: JSON.stringify({ expected, confirm }),
  })
  const response = await withdraw(request, base, 'fake-admin', async (url, init) => {
    calls.push([url, init])
    return calls.length === 1
      ? Response.json({ id }, { status: auth })
      : Response.json({}, { status: deletion })
  })
  return { status: response.status, body: await response.json(), calls }
}

test('withdrawal requires confirmation and authenticated matching test account', async () => {
  for (const [options, status, count] of [
    [{ confirm: false }, 400, 0],
    [{ token: '' }, 401, 0],
    [{ auth: 401 }, 401, 1],
    [{ expected: crypto.randomUUID() }, 403, 1],
    [{ deletion: 500 }, 502, 2],
  ]) {
    const result = await attempt(options)
    assert.equal(result.status, status)
    assert.equal(result.calls.length, count)
    assert.equal(result.body.deleted, false)
  }
})

test('hard delete uses the verified test ID and admin authorization only for deletion', async () => {
  const { calls, body } = await attempt()
  assert.deepEqual(body, { deleted: true })
  assert.equal(calls.length, 2)
  const [[check, first], [remove, second]] = calls
  assert.equal(check, base + '/auth/v1/user')
  assert.equal(first.headers.authorization, 'Bearer test')
  assert.equal(remove, base + '/auth/v1/admin/users/' + id)
  assert.equal(second.method, 'DELETE')
  assert.equal(second.headers.authorization, 'Bearer fake-admin')
  assert.deepEqual(JSON.parse(second.body), { should_soft_delete: false })
})

test('game registration rejects missing, false and non-boolean age confirmation before reservation', async () => {
  let handler
  globalThis.Deno = { serve: fn => { handler = fn } }
  try {
    await import('../supabase/functions/game-register/index.ts')
    for (const age14 of [undefined, false, 'true']) {
      const res = await handler(new Request(base, {
        method: 'POST',
        body: JSON.stringify({ age14, password: 'test-password', device: crypto.randomUUID() }),
      }))
      assert.equal(res.status, 400)
    }
  } finally {
    delete globalThis.Deno
  }
})
