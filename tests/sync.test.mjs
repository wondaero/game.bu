import test from 'node:test'
import assert from 'node:assert/strict'
import { batchUploads, marketPollMs } from '../src/syncPolicy.ts'

test('continuous hits upload the latest state every ten seconds without starvation', t => {
  t.mock.timers.enable({ apis: ['setTimeout'] })
  const writes = []
  let latest = 0
  const batch = batchUploads(() => writes.push(latest), () => true)
  for (let i = 1; i <= 200; i++) {
    latest = i
    batch.schedule()
    t.mock.timers.tick(100)
  }
  t.mock.timers.tick(10_000)
  assert.deepEqual(writes, [100, 200])
  assert.equal(marketPollMs, 60_000)
})

test('forced save cancels a pending hit timer, hidden tabs skip timed retries', t => {
  t.mock.timers.enable({ apis: ['setTimeout'] })
  let sends = 0
  let visible = true
  const batch = batchUploads(() => sends++, () => visible)
  batch.schedule()
  batch.flush()
  t.mock.timers.tick(10_000)
  assert.equal(sends, 1)
  batch.schedule()
  visible = false
  t.mock.timers.tick(10_000)
  batch.schedule()
  visible = true
  t.mock.timers.tick(10_000)
  assert.equal(sends, 1)
  batch.flush()
  assert.equal(sends, 2)
})
