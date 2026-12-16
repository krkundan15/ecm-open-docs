import test from 'node:test'
import assert from 'node:assert/strict'
import { once } from 'node:events'
import { DatabaseSync } from 'node:sqlite'
import { sqlite } from '../apps/api/sqlite.js'
import { digest,repository } from '../apps/api/documents.js'
import { server } from '../apps/api/server.js'
import { features } from '../apps/api/features.js'
import { administration } from '../apps/api/administration.js'
import { customer,documentId,evidenceService,seedForms,citeText } from '../apps/api/evidence.js'
import { scan,recognise,inspectPage } from '../apps/api/recognition.js'
import { benchmark } from '../scripts/phase4-quality.js'
import { fixture,mapping,contract,statement } from '../scripts/phase3-fixtures.js'
import { reopen } from '../apps/api/migration-package.js'

const ref={version:2,page:1}
async function setup(t) {
  const store=sqlite(':memory:'), db=new DatabaseSync(':memory:')
  t.after(()=>{db.close();store.close()})
  const repo=repository(store,'demo',[customer],{actor:'reviewer'})
  await seedForms(repo)
  return {store,db,repo,service:evidenceService(db)}
}
const input=view=>({expected:view.key,layer:view.layer,field:2,value:'90',reason:'Checked the original ink',actor:'forged'})

test('P4.1 · authorised migrated text resolves the exact agreement and statement and rejects a displaced span',async t=>{
  const f=await fixture()
  t.after(f.close)
  const {bundle,trust}=f.job.copy(mapping)
  const db=reopen(bundle,trust)
  t.after(()=>db.close())
  for(const [id,phrase] of [[contract,'60 calendar days'],[statement,'Account fee']]) {
    const anchor=citeText(db,'Counsel',id,phrase)
    assert.deepEqual(citeText(db,'Counsel',id,phrase,anchor),anchor)
    assert.throws(()=>citeText(db,'Counsel',id,phrase,{...anchor,span:[0,2]}),{status:422})
    assert.throws(()=>citeText(db,'Statements',id,phrase),/unavailable/)
  }
})

test('P4.1 · all rotations and skew directions map text to in-bounds original coordinates',()=>{
  for(let rotation=0;rotation<4;rotation++) for(const skew of [-1,0,1]) {
    const data=scan({rotation,skew,notice:'30 DAYS BEFORE RENEWAL',amount:'1200 CENTS',hand:'90'})
    const page=inspectPage(data),result=recognise(data)
    assert.equal(page.rotation,rotation)
    assert.equal(page.skew,skew)
    assert.equal(result.fields[0].value,'30 DAYS BEFORE RENEWAL')
    assert.equal(result.fields[1].value,'1200 CENTS')
    assert.equal(result.fields[2].value,'90')
    assert.equal(result.conflict,true)
    for(const f of result.fields) {
      assert.equal(result.text.slice(...f.span),f.value)
      assert.ok(f.polygon.every(([x,y])=>x>=0&&x<page.width&&y>=0&&y<page.height))
    }
  }
  assert.throws(()=>inspectPage('bad image'),{status:422})
})

test('P4.1 · page retries and engine upgrades preserve previous layers and both original revisions',async t=>{
  const {db,repo,service}=await setup(t)
  const a=await service.open(repo,ref,'recognise')
  const b=await service.open(repo,{...ref,page:2},'recognise')
  assert.equal(b.partial,true)
  assert.ok(b.fields.every(f=>f.requiresReview))
  const upgrade=evidenceService(db,{engine:'glyph-2'})
  const retried=await upgrade.open(repo,{...ref,page:2},'recognise')
  assert.equal(retried.history.length,2)
  assert.equal(retried.engine,'glyph-2')
  assert.equal((await upgrade.open(repo,{...ref,page:2,layer:b.layer})).engine,b.engine)
  assert.deepEqual((await service.open(repo,ref)).history,[a.layer])
  const earlier=await service.open(repo,{version:1,page:1},'recognise')
  assert.notEqual(a.sha256,earlier.sha256)
  assert.equal(earlier.fields[0].value,'30 DAYS BEFORE RENEWAL')
  await assert.rejects(service.open(repo,{...ref,layer:earlier.layer}),{status:422})
  await assert.rejects(service.open(repo,{...ref,page:2,layer:a.layer}),{status:422})
  assert.equal(digest((await repo.read(customer,documentId,2)).bytes),a.sha256)
})

test('P4.1 · altered polygons and corrupt layer checksums block citation replay',async t=>{
  const {db,repo,service}=await setup(t)
  const a=await service.open(repo,ref,'recognise')
  const row=db.prepare('SELECT * FROM evidence_layers WHERE seq=?').get(a.layer)
  const content=JSON.parse(row.content)
  content.fields[0].polygon[0][0]++
  const changed=JSON.stringify(content)
  db.prepare('UPDATE evidence_layers SET content=?,checksum=?').run(changed,digest(changed))
  await assert.rejects(service.open(repo,ref),{status:422})
  db.exec("UPDATE evidence_layers SET checksum='wrong'")
  await assert.rejects(service.open(repo,ref),{status:422})
  assert.equal(digest((await repo.read(customer,documentId,2)).bytes),a.sha256)
})

test('P4.1 · offline manual annotation respects current grants and preserves original bytes',async t=>{
  const {db,repo,store}=await setup(t)
  const offline=evidenceService(db,{enabled:false})
  const initial=await offline.open(repo,ref)
  await assert.rejects(offline.open(repo,ref,'recognise'),{status:409})
  const noted=await offline.open(repo,ref,'annotate',input(initial))
  assert.equal(noted.corrections[0].actor,'reviewer')
  assert.equal(noted.sha256,initial.sha256)
  assert.equal(noted.layer,null)
  const reader=repository(store,'demo',[customer],{authorise:({action})=>action==='read'})
  await assert.rejects(offline.open(reader,ref,'annotate',input(initial)),{status:404})
  await assert.rejects(offline.open(repository(store,'other',[customer]),ref),{status:404})
  await assert.rejects(offline.open(repository(store,'demo',[]),ref),{status:404})
})

test('P4.2 · critical handwriting requires fresh human confirmation and a correction never replaces the layer',async t=>{
  const {repo,service}=await setup(t)
  const a=await service.open(repo,ref,'recognise')
  assert.ok(a.fields[2].requiresReview)
  assert.ok(a.conflict)
  await assert.rejects(service.open(repo,ref,'annotate',{...input(a),reason:''}),{status:400})
  const confirmed=await service.open(repo,ref,'annotate',{...input(a),value:'95'})
  assert.equal(confirmed.fields[2].value,'90')
  assert.equal(confirmed.fields[2].confirmation.value,'95')
  assert.equal(confirmed.fields[2].requiresReview,false)
  assert.equal(confirmed.fields[0].requiresReview,true)
  const b=await service.open(repo,ref,'recognise')
  assert.ok(b.fields[2].requiresReview)
  assert.equal(b.corrections.length,1)
  await assert.rejects(service.open(repo,ref,'annotate',input(a)),{status:409})
  await assert.rejects(service.open(repo,{...ref,page:2},'annotate',input(b)),{status:409})
})

test('P4.2 · held-out field classes have distinct families, denominators, uncertainty and manual routing',()=>{
  const {labels,results}=benchmark()
  assert.equal(new Set(labels.map(l=>l.family)).size,500)
  assert.equal(new Set(labels.map(l=>l.sha256)).size,500)
  assert.equal(results.length,5)
  for(const r of results) {
    assert.equal(r.language,'en-AU')
    assert.equal(r.n,100)
    assert.equal(r.n,r.correct+r.invented+r.corrections+r.missed)
    assert.ok(r.interval95[0]<r.interval95[1])
    if(r.kind==='handwriting') assert.equal(r.mandatory,100)
    else if(r.kind==='degraded') {
      assert.equal(r.disposition,'Manual only')
      assert.ok(r.exact<0.98)
    } else assert.ok(r.exact>=0.98)
  }
  assert.equal(results.find(r=>r.kind==='absent').invented,0)
})

function adminSetup(t) {
  const db=new DatabaseSync(':memory:')
  t.after(()=>db.close())
  let clock=0
  const a=administration(db,{tenant:'a',mode:'Local',clock:()=>clock})
  const token='Bearer '+a.login(a.code).token
  const summary=()=>a.access(token,'overview')
  return {db,a,token,summary,expire:()=>{clock=900000}}
}
test('P4.A · admin login alone exposes integration states and metrics, with tenant isolation and expiry',t=>{
  const {db,a,token,summary,expire}=adminSetup(t)
  const b=administration(db,{tenant:'b',mode:'AWS'})
  assert.throws(()=>a.login('invalid'),{status:401})
  assert.throws(()=>a.access(undefined,'overview'),{status:401})
  assert.throws(()=>b.access(token,'overview'),{status:401})
  a.record('metadata',800,true)
  assert.ok(b.access('Bearer '+b.login(b.code).token,'overview').metrics.every(m=>!m.count))
  assert.equal(summary().integrations.find(i=>i.name==='Amazon S3').state,'Inactive')
  assert.ok(summary().blocked)
  const broken=administration(db,{tenant:'c',mode:'Local',elapsed:()=>NaN})
  broken.timer('GET','/api/session')(200,0)
  const audit=broken.access('Bearer '+broken.login(broken.code).token,'overview')
  assert.ok(audit.incomplete && audit.blocked)
  expire()
  assert.throws(summary,{status:401})
})

test('P4.A · p99 decisions apply to one breached window only and cannot approve healthy or stale readings',t=>{
  const {a,summary,token}=adminSetup(t)
  const metric=()=>summary().metrics.find(m=>m.kind==='metadata')
  const decide=(m,reason='Reviewed synthetic delay')=>a.access(token,'decision',{
    kind:m.kind,snapshot:m.snapshot,decision:'Approved exception',reason,actor:'forged'})
  assert.equal(metric().state,'Untested')
  for(let i=0;i<99;i++) a.record('metadata',500,true)
  a.record('metadata',600,true)
  assert.equal(metric().p99,500)
  assert.throws(()=>decide(metric()),{status:409})
  a.record('metadata',550,true)
  const miss=metric()
  assert.equal(miss.p99,550)
  assert.throws(()=>decide(miss,''),{status:400})
  a.record('metadata',900,true)
  assert.throws(()=>decide(miss),{status:409})
  const active=metric()
  assert.ok(summary().blocked)
  const accepted=decide(active)
  assert.equal(accepted.history[0].actor,'local-admin')
  assert.equal(accepted.blocked,false)
  assert.ok(metric().breach)
  assert.throws(()=>decide(active),{status:409})
  a.record('metadata',999,true)
  assert.equal(metric().state,'Pending')
  a.record('recognition',2,false)
  const failure=summary().metrics.find(m=>m.kind==='recognition')
  assert.equal(failure.state,'Pending')
  a.access(token,'decision',{kind:failure.kind,snapshot:failure.snapshot,decision:'Rejected',reason:'Investigate failure'})
  assert.ok(summary().blocked)
})

test('P4.A · ordinary HTTP sessions cannot inspect admin data or fabricate approvals, and sign-out revokes access',async t=>{
  const store=sqlite(':memory:')
  const repo=repository(store,'demo',[customer])
  const tools=await features(repo)
  const app=server(repo,'Local',tools)
  app.listen(0,'127.0.0.1')
  await once(app,'listening')
  t.after(()=>{app.close();tools.close();store.close()})
  const get=(path,token,payload)=>fetch('http://127.0.0.1:'+app.address().port+path,{
    method:payload?'POST':'GET',headers:token?{Authorization:'Bearer '+token}:{},body:JSON.stringify(payload)})
  const session=await (await get('/api/session')).json()
  assert.equal(session.metrics,undefined)
  assert.equal(session.integrations,undefined)
  assert.equal((await get('/api/admin/overview')).status,401)
  assert.equal((await get('/api/admin/decision',null,{actor:'admin'})).status,401)
  const {token}=await (await get('/api/admin/login',null,{code:tools.admin.code})).json()
  assert.ok(token)
  const data=await (await get('/api/admin/overview',token)).json()
  assert.equal(data.metrics.find(m=>m.kind==='metadata').count,1)
  assert.equal((await get('/api/admin/logout',token,{})).status,200)
  assert.equal((await get('/api/admin/overview',token)).status,401)
})
