import test from 'node:test'
import assert from 'node:assert/strict'
import { DatabaseSync } from 'node:sqlite'
import { EventEmitter } from 'node:events'
import { administration } from '../apps/api/administration.js'
import { distribution,meetsTarget,meter } from '../apps/api/operations/metrics.js'
import { rehearsal } from '../apps/api/operations/rehearsal.js'
import { volume } from '../scripts/phase6-volume.js'
import { singleScans } from '../scripts/phase6-scans.js'
import { recognise,scan,daysInWords } from '../apps/api/recognition.js'

const bytes=Buffer.from('Synthetic signed record')
function setup(t) {
  let now=0
  const s=rehearsal({clock:()=>now})
  t.after(s.close)
  const op=s.issue('north','operator','operator')
  return {s,op,advance:n=>{now+=n},issue:role=>s.issue('north',role,role)}
}

test('P4.2 · one image per notice preserves the frozen baseline and measures the revised layout separately',()=>{
  const {original,paired,partial,streaks,ambiguity}=singleScans()
  assert.equal(original.length,4)
  for(const row of original) {
    assert.equal(row.n,100)
    assert.equal(row.retries,0)
    assert.equal(row.correct,90)
  }
  assert.equal(ambiguity.uniqueImages,1)
  assert.equal(ambiguity.differentNotices,9)
  assert.ok(ambiguity.read.startsWith('?'))
  assert.equal(partial.length,2)
  assert.equal(streaks.length,2)
  for(const row of [...partial,...streaks]) {
    assert.equal(row.recaptures,0)
    assert.equal(row.n,100)
    assert.equal(row.cases.filter(c=>c.streak.length).length,streaks.includes(row)?100:10)
    assert.equal(row.correct+row.unresolved,row.n)
    assert.equal(new Set(row.cases.map(c=>c.hash)).size,100)
    assert.ok(row.correct>row.baseline && row.exact>=.98)
  }
  for(const row of paired) {
    assert.equal(row.recaptures,0)
    assert.equal(row.n,100)
    assert.equal(row.baseline,90)
    assert.ok(row.exact>=.98)
    assert.equal(new Set(row.cases.map(c=>c.newHash)).size,100)
  }
})

test('P4.2 · streak repair needs surviving strokes and keeps the recovered number under review',()=>{
  const read=streak=>recognise(scan({notice:'60 DAYS BEFORE RENEWAL',streak})).fields[0]
  assert.equal(read([1]).value,'60 DAYS BEFORE RENEWAL')
  assert.equal(read([1]).state,'Uncertain')
  assert.equal(read([0,1,2]).value,'?0 DAYS BEFORE RENEWAL')
  // Erase row 3 and add a noisy pixel on row 1. The surviving strokes
  // are now equally close to 6 and 8.
  const ambiguous=Buffer.from(scan({notice:'60 DAYS BEFORE RENEWAL',streak:[3]}),'base64')
  ambiguous[65*252+87]=1
  assert.equal(recognise(ambiguous.toString('base64')).fields[0].value,'?0 DAYS BEFORE RENEWAL')
  assert.equal(read([0,1,2,3,4,5,6]).value,'?0 DAYS BEFORE RENEWAL')
})

test('P4.2 · printed words can support a lost digit but conflicts, amendments and absent wording block use',()=>{
  const notice='60 DAYS BEFORE RENEWAL'
  const read=(words,hand='',damage=true)=>recognise(scan({notice,words,hand,damage,rotation:3,skew:-1}))
  const result=read(daysInWords(60))
  assert.equal(result.fields[0].value,'?0 DAYS BEFORE RENEWAL')
  assert.equal(result.fields[3].value,'SIXTY DAYS')
  assert.equal(result.samePage.value,notice)
  assert.equal(result.samePage.requiresReview,true)
  assert.equal(read('SIXTY FIVE DAYS').samePage.conflict,true)
  assert.equal(read('SEVENTY DAYS','',false).samePage.value,null)
  assert.equal(read('SIXTY DAYS','30').samePage.value,null)
  assert.equal(read('SIXTY MONTHS').samePage.value,null)
  assert.equal(read('').samePage,undefined)
})

test('P6.1 · durable encrypted inventory reconciles all revisions, logical records and byte lengths after reopen',()=>{
  const report=volume(400)
  assert.equal(report.inventory.objects,400)
  assert.equal(report.inventory.documents,200)
  assert.equal(report.inventory.verified,400)
  assert.equal(report.inventory.encryptedBytes,report.inventory.bytes+400*28)
  assert.equal(report.inventory.tenants,2)
  assert.equal(report.monthObserved,false)
  assert.equal(report.gate,'OPEN')
  assert.ok(report.cohorts.every(c=>c.delivery.verified===100))
})

test('P6.1 · exact percentiles, failures, empty cohorts and unit-cost denominators are explicit',()=>{
  const ratings=distribution([...Array(99).fill(500),700])
  assert.equal(ratings.p99ms,500)
  assert.equal(ratings.histogram.buckets.reduce((a,b)=>a+b),100)
  assert.equal(meetsTarget(ratings,distribution([5000])),true)
  assert.equal(meetsTarget(distribution([]),ratings),false)
  assert.equal(meetsTarget(ratings,distribution([1],2)),false)
  assert.equal(meetsTarget(ratings,distribution([5001])),false)
  assert.deepEqual(meter({reads:500,readUSD:1,accepted:4,fieldUSD:4,statementUSD:2,statements:0,
    bytes:2e12,storageUSD:40}),{perThousandVerifiedReads:2,perAcceptedField:1,perThousandStatements:null,perRetainedTB:20})
})

test('P6.1 · monthly delivery includes aborted responses and keeps large originals and metadata separate',t=>{
  const db=new DatabaseSync(':memory:')
  t.after(()=>db.close())
  let clock=Date.parse('2026-11-30T23:59:30Z'),ms=0
  const admin=administration(db,{tenant:'north',mode:'Local',clock:()=>clock,elapsed:()=>ms})
  const header='Bearer '+admin.login(admin.code).token
  const metric=kind=>admin.access(header,'overview').metrics.find(r=>r.kind===kind)
  const path='/api/CUST1001/documents/00000000-0000-4000-a000-000000000001/1'
  function observe(size,sent=true,metadata=false) {
    const stream=new EventEmitter()
    const finish=admin.timer('GET',path+(metadata?'/metadata':''),stream)
    ms+=12
    finish(200,size)
    if(sent)stream.emit('finish')
    stream.emit('close')
  }
  for(let i=0;i<110;i++)observe(2000000)
  observe(2000001)
  observe(0,true,true)
  observe(150,false)
  const m=metric('monthlyOriginal')
  assert.equal(m.count,111)
  assert.equal(m.failures,1)
  assert.equal(m.state,'Pending')
  assert.equal(metric('monthlyMetadata').count,1)
  assert.equal(metric('monthlyLarge').count,1)
  assert.equal(metric('retrieval').count,100)
  clock+=60000
  assert.equal(metric('monthlyOriginal').state,'Untested')
  assert.throws(()=>admin.access(header,'decision',{kind:m.kind,decision:'Approved exception',
    reason:'Stale window',snapshot:m.snapshot}),{status:409})
})

test('P6.1 · role separation, tenant scope and key rotation preserve exact bytes across index generations',t=>{
  const {s,op,issue}=setup(t)
  const reader=issue('reader'),keys=issue('keyAdmin'),exporter=issue('exporter')
  const south=s.issue('south','reader','reader')
  s.save(op,1,1,bytes)
  assert.throws(()=>s.read(south,1,1),/unavailable/)
  assert.throws(()=>s.exportOriginal(op,1,1),/denied/)
  assert.throws(()=>s.rotate(exporter),/denied/)
  assert.throws(()=>s.read(keys,1,1),/denied/)
  assert.equal(s.search(reader,1,1),false)
  s.rebuild(op)
  s.rotate(keys)
  s.rebuild(op,()=>{
    assert.equal(s.search(reader,1,1),true)
    assert.deepEqual(s.read(reader,1,1),bytes)
  })
  assert.deepEqual(s.exportOriginal(exporter,1,1),bytes)
  s.revoke(issue('identityAdmin'),'reader')
  assert.throws(()=>s.search(reader,1,1),/denied/)
  assert.throws(()=>s.read(reader,1,1),/denied/)
})

test('P6.1 · retries and tenant quotas prevent duplicate workflow effects during queue outages',t=>{
  const {s,op}=setup(t)
  const other=s.issue('south','operator','operator')
  s.enqueue(op,'ETL','a')
  s.enqueue(other,'ETL','a')
  assert.equal(s.enqueue(op,'ETL','a'),0)
  assert.throws(()=>s.work(op,6),/limit/)
  assert.throws(()=>s.work(op,1,true),/Interrupted/)
  s.fail('queue')
  assert.throws(()=>s.work(op,1),/unavailable/)
  s.fail('queue',false)
  assert.equal(s.work(op,1),1)
  assert.equal(s.work(op,1),0)
  assert.equal(s.work(other,1),1)
  assert.equal(s.audit().effects,2)
  assert.equal(s.audit().attempts,3)
})

test('P6.2 · a missing mirror cannot acknowledge a zero-loss write and retry leaves exactly two copies',t=>{
  const {s,op}=setup(t)
  s.fail('mirror')
  assert.throws(()=>s.save(op,1,1,bytes),/mirror unavailable/)
  assert.equal(s.audit().receipts,0)
  assert.deepEqual(s.audit().physical,[0,0,0])
  s.fail('mirror',false)
  s.save(op,1,1,bytes)
  assert.deepEqual(s.audit().physical,[1,1,0])
  s.fail('primary')
  assert.equal(s.recover(op,'mirror').missing.length,0)
  assert.deepEqual(s.read(op,1,1),bytes)
  assert.throws(()=>s.save(op,1,2,bytes),/fenced/)
})

test('P6.2 · async standby reports the exact missing receipt and blocks loss windows over fifteen minutes',t=>{
  for(const wait of [900000,900001]) {
    const {s,op,advance}=setup(t)
    s.save(op,1,1,bytes)
    s.replicate(op)
    const late=s.save(op,2,1,bytes,{policy:'async'})
    advance(wait)
    s.fail('primary')
    if(wait===900000) {
      const report=s.recover(op,'standby')
      assert.equal(report.lossWindowMs,wait)
      assert.deepEqual(report.missing,[late.receipt])
      assert.deepEqual(s.read(op,1,1),bytes)
      assert.throws(()=>s.read(op,2,1),/Missing/)
    } else {
      assert.throws(()=>s.recover(op,'standby'),/loss window/)
      assert.throws(()=>s.read(op,1,1),/isolation/)
    }
  }
})

test('P6.2 · standby replays holds, revocation and disposal before reads reopen',t=>{
  const {s,op,advance,issue}=setup(t)
  const custodian=issue('custodian'),reader=issue('reader')
  s.save(op,1,1,bytes,{retentionMs:100})
  s.save(op,2,1,bytes,{retentionMs:100})
  s.replicate(op)
  assert.throws(()=>s.dispose(custodian,2,1),/Preservation/)
  s.hold(custodian,1,1,true)
  s.revoke(issue('identityAdmin'),'reader')
  advance(101)
  s.dispose(custodian,2,1)
  assert.deepEqual(s.audit().physical,[1,1,2])
  s.fail('primary')
  const report=s.recover(op,'standby')
  assert.equal(report.deletions,1)
  assert.deepEqual(s.audit().physical,[1,1,1])
  assert.throws(()=>s.dispose(custodian,1,1),/Preservation/)
  assert.throws(()=>s.read(reader,1,1),/denied/)
  assert.throws(()=>s.read(op,2,1),/unavailable/)
  assert.deepEqual(s.read(op,1,1),bytes)
})

test('P6.2 · corrupt replicas, incomplete journals and unavailable keys keep traffic isolated',t=>{
  for(const fault of ['mirror','control','key','catalogue','storage']) {
    const {s,op}=setup(t)
    s.save(op,1,1,bytes)
    if(['mirror','control'].includes(fault))s.injectCorruption(fault)
    else s.fail(fault)
    assert.throws(()=>s.recover(op,'mirror'))
    assert.throws(()=>s.read(op,1,1),/isolation/)
  }
})

test('P6.2 · isolated worker exercises five independent faults and reconciles recovery and queue receipts',async()=>{
  const report=await operations()
  assert.deepEqual(report.faults,['catalogue','storage','key','queue','model'])
  assert.equal(report.jobs.receipts,9)
  assert.equal(report.jobs.effects,4)
  assert.equal(report.mirror.restored,8)
  assert.equal(report.standby.revocations,1)
  assert.equal(report.gate,'OPEN')
})

async function operations() {
  const db=new DatabaseSync(':memory:')
  try {
    const admin=administration(db,{tenant:'north',mode:'Local'})
    await assert.rejects(admin.rehearse('Bearer invalid'),{status:401})
    const header='Bearer '+admin.login(admin.code).token
    const active=admin.rehearse(header)
    await assert.rejects(admin.rehearse(header),{status:409})
    return await active
  } finally {db.close()}
}
