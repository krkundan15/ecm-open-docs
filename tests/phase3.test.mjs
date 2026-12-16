import test from 'node:test'
import assert from 'node:assert/strict'
import { DatabaseSync } from 'node:sqlite'
import { generateKeyPairSync } from 'node:crypto'
import { migration } from '../apps/api/migration.js'
import { reopen } from '../apps/api/migration-package.js'
import { fixture, mapping, contract, statement, scope, share } from '../scripts/phase3-fixtures.js'
import { agreement } from '../scripts/phase2-fixtures.js'

async function setup(t) {
  const f=await fixture()
  t.after(f.close)
  return f
}

test('P3.1 · inventory is scoped and a dry run does not write checkpoints or copy private drafts',async t=>{
  const f=await setup(t)
  const p=f.job.preview(mapping)
  assert.equal(p.records,10)
  assert.equal(p.changes.length,10)
  assert.equal(p.links,3)
  assert.equal(p.members,2)
  assert.equal(p.pages,3)
  assert.equal(p.heldRecords,4)
  assert.equal(f.job.status().checkpoints,0)
  assert.deepEqual(f.job.history(),[])
  assert.equal(f.job.read(contract,'Operations').toString(),agreement.body)
  assert.deepEqual(f.job.read(statement,'Legal'),f.page)
  assert.throws(()=>f.job.read('agreements/AGR-204/4','Legal'),/unavailable/)
  assert.throws(()=>migration({scope:'other',source:f.source,path:f.stage}),/cohort/)
  assert.ok(f.unchanged())
})

test('P3.1 · unresolved or overlapping mappings cannot publish a copy',async t=>{
  const {job}=await setup(t)
  assert.deepEqual(job.preview({...mapping,Legal:''}).unresolved,['Legal'])
  assert.throws(()=>job.copy({...mapping,Legal:mapping.Operations}),/Resolve/)
  assert.equal(job.status().checkpoints,0)
  assert.throws(()=>job.switchRoute('destination'),/verified/)
  assert.equal(job.status().route,'source')
  job.preview(mapping)
  assert.throws(()=>job.copy({...mapping,Legal:'Unexpected'}),/Repeat the preview/)
  assert.equal(job.status().checkpoints,0)
})

test('P3.1 · signed round trip preserves every original, pinned annex, resource, hold and historical link',async t=>{
  const f=await setup(t)
  const {report,bundle,trust}=f.job.copy(mapping)
  assert.equal(report.differences,0)
  assert.equal(report.records,10)
  const restored=reopen(JSON.parse(JSON.stringify(bundle)),trust)
  try {
    assert.equal(restored.read(contract,'Counsel').toString(),agreement.body)
    assert.deepEqual(restored.read(statement,'Officers'),f.page)
    assert.throws(()=>restored.read(statement,'Statements'),/unavailable/)
    const entries=bundle.destination.body.entries
    assert.equal(new Set(entries.map(e=>e.destinationId)).size,10)
    for (const r of f.source().records) {
      const item=entries.find(e=>e.ref===r.ref)
      assert.deepEqual(item.meta,r.meta)
      assert.equal(item.held,r.held)
      assert.equal(item.retention,r.retention)
      assert.deepEqual(restored.read(r.ref,mapping[r.groups[0]]),Buffer.from(r.data,'base64'))
    }
    const pin=entries.find(e=>e.ref===contract).links[0]
    assert.equal(pin.receiptId,f.annex.receiptId)
    assert.equal(restored.read(pin.ref,'Counsel').toString(),'Synthetic conditions 1')
    assert.equal(entries.find(e=>e.ref===statement).meta.resources.font,'Test Sans')
    assert.throws(()=>reopen(bundle,trust,f.stage),/empty/)
    assert.ok(f.unchanged())
  } finally { restored.close() }
})

test('P3.1 · changed hashes, signatures, rights, swapped originals, duplicates and omissions fail closed',async t=>{
  const f=await setup(t)
  const {bundle,trust}=f.job.copy(mapping)
  for (const corrupt of [
    b=>b.source.signature+='!',
    b=>b.source.body.entries[0].sha256='changed',
    b=>b.destination.body.entries[0].rights.push('Guest'),
    b=>b.destination.body.history.pop(),
    b=>b.originals[0].data=Buffer.from('changed').toString('base64'),
    b=>b.originals.reverse(),b=>b.originals.pop(),b=>b.originals.push(b.originals[0]),
    b=>b.originals[1]=b.originals[0]
  ]) {
    const copy=structuredClone(bundle)
    corrupt(copy)
    assert.throws(()=>reopen(copy,trust))
  }
  assert.throws(()=>reopen(bundle,{...trust,scope:'other'}),/scope/)
  assert.throws(()=>reopen(bundle,{...trust,watermark:'stale'}),/watermark/)
  assert.throws(()=>reopen(bundle,{...trust,sourceKey:generateKeyPairSync('ed25519').publicKey}),/signature/)
  assert.throws(()=>reopen(bundle,{...trust,mapping:{...mapping,Legal:'Guest'}}),/mapping/)
})

test('P3.1 · damaged sources, duplicate share IDs and missing annexes prevent publication',async t=>{
  const f=await setup(t)
  f.shares.push(share('001','Duplicate'))
  assert.throws(()=>f.job.copy(mapping),/Duplicate/)
  f.shares.pop()
  const db=new DatabaseSync(f.path)
  try {
    db.exec("UPDATE revisions SET content=X'00' WHERE pk='synthetic#CUST1001'")
    assert.throws(()=>f.job.copy(mapping),/integrity/)
    db.exec("DELETE FROM revisions WHERE pk='synthetic#CUST1001'")
    assert.throws(()=>f.job.copy(mapping),/Broken revision link/)
    assert.equal(f.job.status().checkpoints,0)
  } finally { db.close() }
})

test('P3.2 · a failed partition resumes after restart without recopying completed versions',async t=>{
  const f=await setup(t)
  f.interrupt(true)
  assert.throws(()=>f.job.copy(mapping),/partition interrupted/)
  assert.equal(f.job.status().checkpoints,3)
  assert.equal(f.job.status().route,'source')
  f.interrupt(false)
  const result=f.restart().copy(mapping)
  assert.equal(result.reused,3)
  assert.equal(result.copied,7)
  assert.equal(f.job.history().filter(e=>e.action==='add').length,10)
  assert.equal(f.job.copy(mapping).copied,0)
  assert.ok(f.unchanged())
})

test('P3.2 · permission drift requires an exact approval even on an unfinished partition',async t=>{
  const f=await setup(t)
  assert.equal(f.job.copy(mapping,{limit:1}).remaining,9)
  f.restrict()
  const p=f.job.preview(mapping)
  assert.deepEqual(p.access.map(r=>r.ref),[contract])
  assert.throws(()=>f.job.copy(mapping),/review/)
  assert.throws(()=>f.job.read(contract,'Operations'),/unavailable/)
  f.shares[0]=share('001','Changed')
  assert.throws(()=>f.job.copy(mapping,{approval:p.review}),/review/)
  const result=f.job.copy(mapping,{approval:f.job.preview(mapping).review})
  assert.equal(result.report.differences,0)
  assert.ok(f.job.history().some(e=>e.action==='access-approved'))
  f.job.switchRoute('destination')
  assert.throws(()=>f.job.read(contract,'Operations'),/unavailable/)
  assert.equal(f.job.read(contract,'Legal').toString(),agreement.body)
  assert.ok(f.unchanged())
})

test('P3.2 · replay one addition, correction and deletion and reverse both historical routes',async t=>{
  const f=await setup(t)
  const job=f.job
  job.copy(mapping)
  job.switchRoute('destination')
  f.shares.splice(0,2,share('001','Updated'),share('003','Added'))
  assert.throws(()=>job.read(contract,'Legal'),/current verified/)
  assert.equal(job.status().route,'source')
  assert.deepEqual(job.preview(mapping).changes.map(d=>d.action),['update','add','remove'])
  const r=job.copy(mapping)
  assert.equal(r.reused,8)
  job.switchRoute('destination')
  assert.throws(()=>job.read('shares/002/1','Legal'),/unavailable/)
  assert.equal(job.read('shares/001/1','Legal').toString(),'Updated')
  assert.equal(job.read('shares/003/1','Legal').toString(),'Added')
  const original=[contract,statement].map(ref=>job.read(ref,'Legal'))
  job.switchRoute('source')
  assert.deepEqual([contract,statement].map(ref=>job.read(ref,'Legal')),original)
  assert.ok(f.unchanged())
})

test('P3.2 · revocation invalidates an active route and a held deletion stays quarantined',async t=>{
  const f=await setup(t)
  const job=migration({scope,source:()=>{
    const snapshot=f.source()
    if (removed) snapshot.records=snapshot.records.filter(r=>!r.ref.includes('S-018'))
    return snapshot
  }})
  let removed=false
  t.after(()=>job.close())
  job.copy(mapping)
  job.switchRoute('destination')
  f.restrict()
  assert.throws(()=>job.read(contract,'Operations'),/verified/)
  assert.throws(()=>job.read(contract,'Operations'),/unavailable/)
  removed=true
  assert.throws(()=>job.copy(mapping),/Held record/)
  assert.match(job.status().quarantine,/Held record/)
  assert.equal(job.status().route,'source')
})

test('P3.2 · a source change during final comparison prevents destination activation',async t=>{
  const f=await setup(t)
  let reads=0
  const job=migration({scope,source:()=>{
    if (++reads===2) f.shares.push(share('005','Late addition'))
    return f.source()
  }})
  t.after(()=>job.close())
  assert.throws(()=>job.copy(mapping),/changed during transfer/)
  assert.throws(()=>job.switchRoute('destination'),/verified/)
  assert.equal(job.copy(mapping).reused,10)
  assert.ok(f.unchanged())
})
