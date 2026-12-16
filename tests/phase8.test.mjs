import test from 'node:test'
import assert from 'node:assert/strict'
import { DatabaseSync } from 'node:sqlite'
import { protocol,confidence,evaluate } from '../apps/api/operations/comparison.js'
import { trial,joint,issue } from '../apps/api/operations/readiness.js'
import { administration } from '../apps/api/administration.js'
import { fleet } from '../apps/api/operations/cells.js'
import { sqlite } from '../apps/api/sqlite.js'
import { repository } from '../apps/api/documents.js'
import { inspectLoss } from '../scripts/phase8-scans.js'

test('P8.1 · frozen plan fixes order, protection, thresholds and cache conditions before running',()=>{
  const p=protocol()
  assert.deepEqual(p,protocol())
  assert.equal(p.schedule.length,12)
  assert.equal(p.generativeAI,false)
  assert.equal(new Set(p.schedule.map(r=>r.order[0])).size,2)
  assert.equal(p.schedule.filter(r=>r.mode==='warm').length,6)
  assert.throws(()=>evaluate({...p,requests:10},[]),/changed/)
  assert.throws(()=>evaluate(p,[]),/Incomplete/)
})

test('P8.1 · paired lower bounds use full pairs, correct metric direction and refuse absent evidence',()=>{
  const repeated=(a,b)=>Array.from({length:8},()=>({control:{readP99:a,statementsPerHour:a},trial:{readP99:b,statementsPerHour:b}}))
  assert.equal(confidence(repeated(100,75),'readP99').lower95,.25)
  assert.equal(confidence(repeated(100,125),'statementsPerHour').clears,true)
  assert.equal(confidence(repeated(100,125),'readP99').clears,false)
  const unstable=repeated(100,65)
  unstable[0].trial.readP99=160
  const result=confidence(unstable,'readP99')
  assert.ok(result.estimate>.20&&result.lower95<.20)
  assert.throws(()=>confidence([],'readP99'))
  assert.throws(()=>confidence(repeated(0,10),'readP99'))
  assert.throws(()=>confidence(repeated(10,NaN),'readP99'))
})

test('P8.1 · pinned original, private checkout, denied reads and subscription retries survive migration',async()=>{
  const r=await trial(protocol(2),'warm')
  assert.deepEqual(r.work,{revisions:2,linkedRevision:1,events:2,checkoutConflict:true,aclDenied:true})
  assert.equal(r.requests,100)
  assert.ok(r.readP99>=r.nativeReadP99&&r.recoveryMs>0&&r.zoneMs>0)
})

test('P8.2 · reports reject a missing page, duplicated page, changed amount and foreign account before sealing',async t=>{
  const store=sqlite(':memory:',{phase2:true})
  t.after(()=>store.close())
  const w=repository(store,'lab',['CUST1001']).workflows
  for(const alter of [x=>x.pages.pop(),x=>x.pages[0]=x.pages[1],x=>x.totalCents++,x=>x.pages[0].account='FOREIGN']) {
    const input=issue(32)
    alter(input)
    await assert.rejects(w.sealReport('CUST1001',input),{status:422})
  }
  const saved=await w.sealReport('CUST1001',issue(32))
  assert.equal(saved.pageCount,96)
  assert.equal(saved.totalCents,158592)
})

test('P8.2 · first pages and full reprints match the reference after encrypted restore and retention checks',async()=>{
  const r=await trial(protocol(2),'fresh')
  assert.equal(r.statements,32)
  assert.equal(r.pages,96)
  assert.equal(r.reconciled,true)
  assert.ok(r.pageP99>=r.nativePageP99&&r.statementsPerHour>0)
})

test('P8.3 · coexistence remains mandatory for self-controls and unmatched or failed runs are rejected',async()=>{
  const plan=protocol(2)
  const arm=await trial(plan,'fresh')
  const rows=plan.schedule.map(spec=>({...spec,control:{...arm},trial:{...arm}}))
  const result=evaluate(plan,rows)
  assert.equal(result.gate,'OPEN')
  assert.equal(result.eligible,false)
  assert.equal(result.decision,'Continue coexistence')
  for(const change of [{errors:1},{plan:'another'},{pages:95},{cents:1},{work:null},{requests:99},{reconciled:false}]) {
    const changed=structuredClone(rows)
    Object.assign(changed[0].control,change)
    assert.throws(()=>evaluate(plan,changed),/Unmatched/)
  }
  const reordered=structuredClone(rows)
  reordered[0].order.reverse()
  assert.throws(()=>evaluate(plan,reordered),/Order/)
})

test('P8.3 · impaired cell and nightly batch preserve both destination changes through fenced reverse replay',async()=>{
  const r=await joint()
  assert.equal(r.forward.replayed,33)
  assert.equal(r.reverse.replayed,2)
  assert.equal(r.verified,67)
  assert.equal(r.peerReads,32)
  assert.equal(r.finalGeneration,3)
  assert.equal(r.missing+r.duplicate,0)
  assert.equal(r.authority,'Source')
  assert.ok(r.staleWritersDenied)
})

test('P8.3 · corrupt return copy keeps authority on the destination and never admits two writers',t=>{
  const f=fleet()
  t.after(f.close)
  const a=f.access('north',0),src=a.current()
  const bytes=Buffer.from('Synthetic original')
  a.write(src,1,1,bytes)
  f.move(src,1)
  const dest=a.current()
  a.write(dest,1,2,bytes)
  f.damageMirror(0)
  let frozen=false
  assert.throws(()=>f.move(dest,0,()=>{},()=>{
    assert.throws(()=>a.write(dest,1,3,bytes),/frozen/)
    frozen=true
  },{reverse:true}))
  assert.ok(frozen)
  assert.deepEqual(a.current(),dest)
  assert.throws(()=>a.write(src,1,3,bytes),/fenced/)
  a.write(dest,1,3,bytes)
  assert.deepEqual(a.read(1,3),bytes)
})

test('P8.3 · signed-out and expired administrators cannot run a replacement rehearsal',async t=>{
  const db=new DatabaseSync(':memory:')
  t.after(()=>db.close())
  let now=0
  const a=administration(db,{tenant:'lab',mode:'Local',clock:()=>now})
  const header='Bearer '+a.login(a.code).token
  assert.ok(a.access(header,'overview').integrations.some(i=>i.name==='Replacement readiness'))
  now=900001
  await assert.rejects(a.rehearse(header,'readiness'),{status:401})
  await assert.rejects(a.rehearse(undefined,'readiness'),{status:401})
})

test('P4.2 · original image hashes, all misses and single-scan ambiguity stay visible during deep repair',()=>{
  const r=inspectLoss()
  assert.equal(r.recaptures,0)
  assert.equal(r.gate,'OPEN')
  assert.equal(r.original.length,4)
  for(const c of r.original) {
    assert.ok(c.unchanged&&c.n===100&&c.correct===90&&c.retries===0)
    assert.ok(c.failed.every(f=>f.identicalAlternatives===9))
  }
  assert.equal(r.loss.length,40)
  assert.ok(r.loss.every(f=>f.visibleRows===0&&f.compatible===9&&f.reading.startsWith('?')))
  for(const set of r.sensitivity) {
    assert.equal(set.n,180)
    assert.equal(set.incorrect,0)
    assert.ok(set.rows.every(x=>x.manual))
    if(set.covered<=5)assert.ok(set.correct>set.prior)
    else assert.equal(set.correct,0)
  }
})
