import { levelOffer, sharedOffer, catalog, rank } from '../src/market.ts'
import { edition, issueDay } from '../src/economy.ts'
let seed = 2751
const roll = () => (seed = (Math.imul(seed,1664525)+1013904223)>>>0)/2**32
// One contract per market round. No set bonuses, coupon savings or capacity competition.
for (const strategy of ['random','safety','expected']) {
  const balances = []
  let trades = 0
  for (let run = 0; run < 200; run++) {
    let cash = 100
    const state = {wins: catalog.map(()=>0)}
    for (let i=0; i<180; i++) {
      const round = 250000 + run*12+i
      const changes = edition(issueDay(round*7200000)).changes
      const candidates = changes.map(({kind,total}) =>
        levelOffer(sharedOffer(round,kind),round,state,rank(cash),undefined,total))
        .filter(p => p.min<=cash && p.time<=120)
      const stake = p => Math.min(p.max,Math.max(p.min,Math.floor(cash/4)))
      const score = p => strategy==='safety' ? p.p : stake(p)*(p.p*p.m+(1-p.p)*p.f-1)
      const p = strategy==='random' ? candidates[Math.floor(roll()*candidates.length)] :
        candidates.reduce((a,b)=>score(a)>score(b)?a:b)
      const ok = roll()<p.p
      if(ok) state.wins[p.kind]++
      cash += Math.round(stake(p)*(ok?p.m:p.f))-stake(p)
      trades++
      if(!cash) break
    }
    balances.push(cash)
  }
  balances.sort((a,b)=>a-b)
  console.log(strategy,{trades,median:balances[100],bankrupt:balances.filter(v=>!v).length})
}
