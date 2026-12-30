import test from 'node:test'
import assert from 'node:assert/strict'
import { edition, issueDay, dateLabel, profiles } from '../src/economy.ts'
import { dailyStories, writeEdition, headlines } from '../src/news.ts'
import { stages } from '../src/stages.ts'
import { sharedOffer, levelOffer, catalog } from '../src/market.ts'
import { create, place, advance } from '../src/engine.ts'

test('KST six o’clock changes issue even halfway through a two-hour round', () => {
  const edge = Date.parse('2026-12-31T21:00:00Z')
  assert.equal(dateLabel(issueDay(edge-1)), '2026-12-31')
  assert.equal(dateLabel(issueDay(edge)), '2027-01-01')
  assert.deepEqual(edition(issueDay(edge)), edition(issueDay(edge+86399999)))
})

test('all 336 headlines rotate, five different products per day and one weekly feature', () => {
  const seen = new Set()
  let specials = 0
  for (let d=20000; d<20336; d++) {
    const issue = edition(d)
    if (issue.special) specials++
    const stories = dailyStories(d)
    assert.equal(new Set(stories.map(s=>s.kind)).size,5)
    for (const story of stories) {
      seen.add(story.title)
      const c = issue.changes[story.kind]
      assert.equal(c.total,c.cycle+c.seasonal+c.event+story.news)
    }
  }
  assert.equal(specials,48)
  assert.equal(seen.size,336)
  assert.equal(headlines.flat().length,336)
})

test('copy provider cannot change market data; invalid output falls back', async () => {
  const stories = dailyStories(20500)
  assert.deepEqual(await writeEdition(20500,async()=>[]),stories)
  assert.deepEqual(await writeEdition(20500,async()=>{throw Error()}),stories)
  assert.deepEqual(await writeEdition(20500,async()=>stories.map(s=>({...s,news:500}))),stories)
})

test('560 distinct titles, rising multipliers and limits, all ranks retain risk choices', () => {
  assert.equal(new Set(stages.flat()).size,560)
  assert.equal(profiles.length,catalog.length)
  for (let kind=0;kind<catalog.length;kind++) {
    assert.equal(stages[kind].length,20)
    const base = sharedOffer(250000,kind)
    let last
    for (let level=1;level<=20;level++) {
      const s = {wins:catalog.map(()=>3*(level-1))}
      const q = levelOffer(base,250000,s,9)
      assert(q.p>=0.01 && q.p<=1 && q.m>1 && q.max>=q.min)
      if (last) assert(q.p<=last.p && q.m>last.m && q.max>last.max)
      last=q
    }
  }
})

test('news applies before lower-level reduction, contract and promotion survive rollover', () => {
  const s = create()
  s.shared=true
  s.wins=catalog.map(()=>2)
  const base = {...sharedOffer(1,0),m:1.5}
  const q = levelOffer(base,1,s,0,1,20)
  assert.equal(q.m,1.6)
  assert(place(s,q,100))
  assert.equal(levelOffer(base,1,s,0,1,-20).m,1.4)
  advance(s,q.time)
  assert.equal(s.history[0].paid,160)
  assert.match(s.history[0].promotion,/주머니 조약돌/)
  assert.equal(levelOffer(base,1,s,0,1,20).m,1.3)
})
