import assert from 'node:assert/strict'
import test from 'node:test'
import { DatabaseSync } from 'node:sqlite'
import { administration } from '../apps/api/administration.js'
import { asOf,examples,permissions,manifest,rehearsal,compare,candidate,learningDrill } from '../apps/api/operations/learning.js'
import { columnTrial,originalTrial } from '../scripts/phase10-scans.js'

test('ML.1 · reproduce the approved revision manifest independently of arrival order',()=>{
  const rows=examples(),registry=permissions()
  const m=manifest(rows,registry)
  assert.equal(m.root,'9d54e1716c230fb7f9c59024af74c9d3b2a059339b660e193df688282801cacb')
  assert.deepEqual(manifest(rows.reverse(),registry),m)
  assert.equal(m.entries.length,32)
  assert.equal(m.entries.filter(e=>e.split==='evaluation').length,24)
  const result=learningDrill('dataset')
  assert.equal(result.job.state,'Completed')
  assert.equal(result.job.staged,0)
  assert.equal(result.training,false)
})

test('ML.1 · deny missing consent, expired grants, changed scope and cross-customer pooling',()=>{
  const rows=examples()
  for(const change of [{tenant:'south'},{customer:'CUST1002'},{audience:'other'},{purpose:'other'},
    {expires:asOf},{expires:NaN},{permission:'read'},{permission:undefined}]) {
    const grants=permissions()
    Object.assign(grants.values().next().value,change)
    assert.throws(()=>manifest(rows,grants),/Permission/)
  }
  assert.throws(()=>manifest(rows,new Map()),/Permission/)
  assert.throws(()=>manifest(rows,permissions(),asOf+86400000),/Permission/)
})

test('ML.1 · deny changed content, relabelled revisions and evaluation family overlap',()=>{
  for(const change of [{revision:4},{original:'edited'},{split:'evaluation'},{allowed:false},{question:'edited'}]) {
    const rows=examples()
    Object.assign(rows[0],change)
    assert.throws(()=>manifest(rows,permissions()),/Permission/)
  }
  const rows=examples()
  assert.throws(()=>manifest([...rows,{...rows[0],split:'evaluation'}],permissions()),/Duplicate/)
  assert.throws(()=>manifest(rows.slice(0,8),permissions()),/Incomplete/)
})

test('ML.1 · withdrawing a processed source stops the job and excludes it from the rebuild',()=>{
  const rows=examples(),grants=permissions(),job=rehearsal(rows,grants)
  job.step()
  assert.equal(job.step().staged,2)
  assert.throws(()=>job.withdraw('unrelated'),/Unknown/)
  const stopped=job.withdraw('agreement-01@1')
  assert.equal(stopped.state,'Stopped')
  assert.equal(stopped.quarantined,true)
  assert.equal(stopped.active,'base')
  assert.equal(stopped.staged,0)
  assert.throws(()=>job.step(),/closed/)
  assert.throws(()=>manifest(rows,grants),/Permission/)
  assert.notEqual(manifest(rows.slice(1),grants).root,stopped.root)
})

test('ML.1 · detect expiry and out-of-band revocation before the next checkpoint',()=>{
  for(const expire of [true,false]) {
    let clock=asOf
    const grants=permissions(),job=rehearsal(examples(),grants,()=>clock)
    job.step()
    if(expire)clock+=86400000
    else grants.delete('agreement-01@1')
    const result=job.step()
    assert.equal(result.processed,1)
    assert.equal(result.staged,0)
    assert.equal(result.active,'base')
    assert.equal(result.state,'Stopped')
  }
})

test('ML.2 · compare the same 24 scoped decisions with distinct family groups and hold promotion',()=>{
  const r=compare()
  assert.equal(r.pairs.length,24)
  assert.equal(new Set(r.pairs.map(p=>p.id)).size,24)
  assert.equal(r.pairs.filter(p=>p.base).length,18)
  assert.equal(r.pairs.filter(p=>p.candidate).length,24)
  assert.equal(r.disclosures+r.badCitations,0)
  assert.equal(r.tokens,192)
  assert.ok(r.modelledReduction>=0.10)
  assert.equal(r.decision,'Hold for independent review')
  assert.equal(r.promoted,false)
  assert.deepEqual(r.reasons,[])
})

test('ML.2 · reject incorrect citations, disclosures, regressions and unsupported timing gains',()=>{
  const unsafe=learningDrill('evaluation').unsafe
  assert.equal(unsafe.disclosures,12)
  assert.equal(unsafe.badCitations,12)
  assert.equal(unsafe.decision,'Quarantined')
  assert.ok(unsafe.reasons.includes('Group regression'))
  assert.ok(unsafe.reasons.includes('Review time target missed'))
  const extra=compare(row=>candidate(row)?{...candidate(row),privateNote:'synthetic'}:null)
  assert.equal(extra.disclosures,12)
  assert.equal(extra.promoted,false)
})

test('ML.2 · enforce token bounds before inference and refuse unsupported operations',()=>{
  let calls=0
  for(const budget of [0,-1,Infinity,257,NaN])
    assert.throws(()=>compare(()=>{calls++},budget),/budget/)
  assert.equal(calls,0)
  assert.throws(()=>learningDrill('train'),/Unknown/)
  assert.throws(()=>learningDrill('promote'),/Unknown/)
})

test('ML.2 · restrict exercises to local administrators and route slow jobs to performance review',async t=>{
  const db=new DatabaseSync(':memory:')
  t.after(()=>db.close())
  let time=0
  const local=administration(db,{mode:'Local',tenant:'north',elapsed:()=>time+=2100})
  const cloud=administration(db,{mode:'AWS',tenant:'north'})
  await assert.rejects(local.rehearse('','dataset'),e=>e.status===401)
  await assert.rejects(cloud.rehearse('Bearer '+cloud.login(cloud.code).token,'dataset'),e=>e.status===404)
  const auth='Bearer '+local.login(local.code).token
  await local.rehearse(auth,'dataset')
  const m=local.access(auth,'overview').metrics.find(r=>r.kind==='modelGovernance')
  assert.equal(m.state,'Pending')
  assert.equal(m.count,1)
  local.access(auth,'logout')
  await assert.rejects(local.rehearse(auth,'evaluation'),e=>e.status===401)
})

test('P4.2 · audit every original raster and preserve abstention under complete digit loss',()=>{
  const r=originalTrial()
  assert.equal(r.correct,360)
  assert.equal(r.needed,32)
  assert.equal(r.gate,'OPEN')
  assert.equal(r.recaptures,0)
  for(const c of r.original) {
    assert.equal(c.failed.length,10)
    assert.ok(c.cases.every(row=>row.observed===row.target||row.observed.startsWith('?')))
  }
})

test('P4.2 · recover unique vertical damage readings and keep all ambiguous digits for review',()=>{
  const r=columnTrial()
  assert.equal(r.n,720)
  assert.equal(r.wrong,0)
  assert.equal(r.manual,r.n)
  assert.ok(r.correct>=511 && r.correct>r.previous)
})
