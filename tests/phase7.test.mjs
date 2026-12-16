import test from 'node:test'
import assert from 'node:assert/strict'
import { DatabaseSync } from 'node:sqlite'
import { administration } from '../apps/api/administration.js'
import { fleet } from '../apps/api/operations/cells.js'
import { scan,recognise } from '../apps/api/recognition.js'
import { volume } from '../scripts/phase6-volume.js'
import { auditScans } from '../scripts/phase7-scans.js'

const data=Buffer.from('renewal clause')
function lab(t,options) {
  const f=fleet(options)
  t.after(f.close)
  return f
}

test('P7.1 · offline backup replaces the lost synthetic source and verifies every restored object',()=>{
  const v=volume(400,{restore:true})
  assert.equal(v.recovery.restored,400)
  assert.equal(v.inventory.verified,400)
  assert.equal(v.monthObserved,false)
})

test('P7.1 · authorise before ranking and suppress superseded or unindexed text across four cells',t=>{
  const f=lab(t)
  f.batch(()=>{
    for(let i=0;i<4;i++) {
      const a=f.access('north',i)
      for(let id=1;id<=14;id++)a.write(a.current(),id,1,data,{restricted:id<5})
      a.drain()
    }
  })
  const results=f.search('north','renewal')
  assert.equal(results.hits.length,25)
  assert.equal(new Set(results.hits.map(h=>h.shard)).size,4)
  assert.ok(results.hits.every(h=>h.id>=5))
  assert.equal(f.search('south','renewal').hits.length,0)
  assert.throws(()=>f.access('north',0).read(1,1),/Unavailable/)
  assert.throws(()=>f.access('north',0).metadata(1,1),/Unavailable/)
  assert.throws(()=>f.search('unknown','renewal'))
  const a=f.access('north',0)
  a.write(a.current(),5,2,Buffer.from('changed'))
  const pending=f.search('north','renewal')
  assert.equal(pending.pending,1)
  assert.equal(pending.partial,true)
  assert.ok(!pending.hits.some(h=>h.id===5&&h.shard===0))
  a.rebuild()
  assert.equal(f.search('north','changed').hits[0].version,2)
})

test('P7.1 · index lag includes slow text and reports unrecognised scans separately',t=>{
  let clock=0
  const f=lab(t,{clock:()=>clock}),a=f.access('north',0)
  a.write(a.current(),1,1,data)
  a.write(a.current(),2,1,Buffer.from(scan({notice:'60 DAYS BEFORE RENEWAL'}),'base64'),{kind:'scan'})
  clock=300001
  assert.deepEqual(a.drain(),[300001])
  const pending=f.search('north','renewal')
  assert.equal(pending.scans,1)
  assert.equal(pending.pending,0)
  assert.equal(pending.partial,true)
  f.recogniseScan('north',0,2,1)
  const done=f.search('north','renewal')
  assert.equal(done.partial,false)
  assert.equal(done.hits.length,2)
})

test('P7.1 · admin access and one worker at a time protect capacity measurements',async t=>{
  const db=new DatabaseSync(':memory:')
  t.after(()=>db.close())
  const a=administration(db,{tenant:'north',mode:'Local'})
  await assert.rejects(a.rehearse('Bearer invalid','capacity'),{status:401})
  const header='Bearer '+a.login(a.code).token
  const task=a.rehearse(header,'capacity')
  await assert.rejects(a.rehearse(header),{status:409})
  const report=await task
  assert.ok(report.withinTargets)
  assert.equal(report.nightly.pages,42)
  assert.equal(report.nightly.verified,42)
  assert.equal(report.validatedLimit,null)
  assert.equal(report.costUSD,null)
  assert.equal(report.gate,'OPEN')
  assert.ok(report.cohorts.every(c=>c.withinFiveMinutes>=.99&&c.searchP95<=2000))
  assert.equal(a.access(header,'overview').metrics.find(m=>m.kind==='cellCapacity').count,1)
  a.access(header,'logout')
  await assert.rejects(a.rehearse(header,'capacity'),{status:401})
})

test('P7.2 · forward move and reversal fence both previous leases and preserve all references',t=>{
  const f=lab(t),a=f.access('north',0),initial=a.current()
  const receipts=[a.write(initial,1,1,data)]
  for(const cell of [1,0]) {
    const old=a.current()
    const move=f.move(old,cell,()=>{
      assert.equal(a.current().owner,old.owner)
      receipts.push(a.write(old,1,receipts.length+1,Buffer.from('renewal '+cell)))
    })
    assert.equal(move.replayed,1)
    assert.equal(move.generation,receipts.length)
    assert.throws(()=>a.write(old,1,receipts.length+1,data),/fenced/)
    assert.throws(()=>a.write(initial,1,receipts.length+1,data),/fenced/)
    assert.throws(()=>a.write(a.current(),1,1,data),/conflict/)
    for(const r of receipts)assert.deepEqual(a.metadata(1,r.version),r)
    assert.equal(f.search('north','renewal').hits.length,1)
    assert.equal(f.inventory().reduce((n,r)=>n+r.revisions,0),receipts.length)
  }
})

test('P7.2 · corrupt or isolated destination cannot take ownership and a clean retry succeeds',t=>{
  const f=lab(t),a=f.access('north',0),old=a.current()
  a.write(old,1,1,data)
  assert.throws(()=>f.move(old,1,()=>f.damageMirror(1)))
  assert.deepEqual(a.current(),old)
  assert.throws(()=>f.move(old,1,()=>f.isolate(1)),/isolated/)
  assert.deepEqual(a.read(1,1),data)
  a.write(old,1,2,data)
  f.isolate(1,false)
  assert.equal(f.move(old,1).verified,2)
})

test('P7.2 · zone loss preserves reads, blocks single-copy writes and rejects a damaged mirror',t=>{
  const f=lab(t),a=f.access('north',0),old=a.current()
  a.write(old,1,1,data)
  assert.equal(f.loseZone(0).verified,1)
  assert.deepEqual(a.read(1,1),data)
  assert.throws(()=>a.write(old,1,2,data),/copy unavailable/)
  assert.deepEqual(f.search('north','renewal').unavailable,[0])
  f.restore(0)
  a.write(old,1,2,data)
  f.damageMirror(0)
  assert.throws(()=>f.loseZone(0))
  assert.deepEqual(a.read(1,2),data)
})

test('P7.2 · backlog and isolation remain local while another tenant reads and writes',t=>{
  const f=lab(t,{maxPending:2}),a=f.access('north',0),b=f.access('south',1)
  a.write(a.current(),1,1,data)
  a.write(a.current(),2,1,data)
  assert.throws(()=>a.write(a.current(),3,1,data),/Backlog/)
  assert.equal(a.pending(),2)
  a.drain(1)
  a.write(a.current(),3,1,data)
  f.isolate(0)
  assert.throws(()=>a.read(1,1),/isolated/)
  assert.throws(()=>a.write(a.current(),4,1,data),/isolated/)
  b.write(b.current(),1,1,data)
  b.drain()
  assert.deepEqual(b.read(1,1),data)
  assert.equal(f.search('south','renewal').hits.length,1)
  assert.equal(f.search('south','renewal').partial,true)
})

test('P4.2 · unchanged degraded scans retain all failures and counterfactuals prove full coverage loss',()=>{
  const {original,partial,gate}=auditScans()
  assert.equal(gate,'OPEN')
  assert.equal(original.length,4)
  for(const r of original) {
    assert.equal(r.unchanged,true)
    assert.equal(r.n,100)
    assert.equal(r.retries,0)
    assert.equal(r.correct,90)
    assert.equal(r.failed.length,r.n-r.correct)
    assert.ok(r.failed.every(f=>f.identicalAlternatives===9))
  }
  for(const r of partial) {
    assert.equal(r.n,100)
    assert.equal(r.retries,0)
    assert.ok(r.exact>=.98&&r.correct>r.previous)
    assert.equal(r.wrong,0)
    assert.ok(r.cases.every(c=>c.review))
  }
})

test('P4.2 · total occlusion is flagged at all orientations without filling the missing digit',()=>{
  for(let rotation=0;rotation<4;rotation++)for(const skew of [-1,0,1]) {
    const row=recognise(scan({notice:'87 DAYS BEFORE RENEWAL',damage:true,rotation,skew})).fields[0]
    assert.equal(row.value,'?7 DAYS BEFORE RENEWAL')
    assert.deepEqual(row.occlusions,[{position:0,rows:7,total:true}])
    assert.equal(row.state,'Uncertain')
  }
})
