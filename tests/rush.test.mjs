import test from 'node:test'
import assert from 'node:assert/strict'
import { activePair, rushClock } from '../src/rush.ts'

test('server epoch anchors elapsed clicks independently of local wall clock', () => {
  const elapsed = rushClock(1800000000000, 420.75)
  assert.equal(elapsed(420.75), 0)
  assert.equal(elapsed(5421), 5000)
  assert.equal(elapsed(300420.75), 300000)
})

test('server pair windows exclude early, expired, repeated and post-round clicks', () => {
  const events = [{at:5000,life:1500},{at:299900,life:300}]
  assert.equal(activePair(events,4999,-1),-1)
  assert.equal(activePair(events,5000,-1),0)
  assert.equal(activePair(events,6499,0),-1)
  assert.equal(activePair(events,6500,-1),-1)
  assert.equal(activePair(events,299999,0),1)
  assert.equal(activePair(events,300000,0),-1)
})
