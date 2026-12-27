import test from 'node:test'
import assert from 'node:assert/strict'
import { changePassword, passwordError } from '../src/password.ts'

const user = { id: 'test', email: 'test@players.invalid' }
const current = 'old-password'
const next = 'new-password'

test('password rules use UTF-8 bytes and require confirmation', () => {
  for (const invalid of ['short', '가'.repeat(25), '         a']) {
    assert.ok(passwordError(invalid, invalid))
  }
  assert.ok(passwordError(next, current))
  assert.equal(passwordError('가'.repeat(24), '가'.repeat(24)), '')
})

for (const scenario of ['wrong password', 'different user', 'update rejected', 'success']) {
  test('password change: ' + scenario, async () => {
    const calls = []
    const auth = {
      async signInWithPassword(credentials) {
        assert.deepEqual(credentials, { email: user.email, password: current })
        if (scenario === 'wrong password') return { error: { status: 400 } }
        return { data: { user: scenario === 'different user' ? { id: 'other' } : user } }
      },
      async updateUser(attributes) {
        calls.push('update')
        assert.deepEqual(attributes, { current_password: current, password: next })
        return { error: scenario === 'update rejected' }
      },
      async signOut(options) {
        assert.equal(options.scope, 'local')
        calls.push('logout')
      },
    }
    const result = await changePassword(auth, user, current, next, next)
    assert.equal(result === '', scenario === 'success')
    assert.deepEqual(calls, scenario === 'wrong password' ? [] :
      scenario === 'different user' ? ['logout'] : ['update', 'logout'])
  })
}
