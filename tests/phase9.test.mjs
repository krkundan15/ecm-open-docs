import test from 'node:test'
import assert from 'node:assert/strict'
import { generateKeyPairSync,randomBytes } from 'node:crypto'
import { DatabaseSync } from 'node:sqlite'
import { administration } from '../apps/api/administration.js'
import { digest } from '../apps/api/documents.js'
import { planFor,locate,routing } from '../apps/api/operations/campaign-plan.js'
import { inventory,authenticate,certify,reconcile } from '../apps/api/operations/inventory.js'
import { objects,seal } from '../apps/api/operations/objects.js'
import { movement,validateExport } from '../apps/api/operations/campaign.js'
import { noticeLab,verifyNotice } from '../apps/api/operations/notice-source.js'
import { scanAudit } from '../scripts/phase9-scans.js'

test('P9.A · projected boundaries include the final record and avoid 32-bit truncation',()=>{
  for(const [id,target,count] of [['A',7e9,100],['B',1e10,143]]) {
    const p=planFor(id,true)
    assert.equal(p.target,target)
    assert.equal(p.qualified,false)
    assert.equal(routing(id).boundaryProbes,count*2)
    for(const n of [1,70000000,70000001,2**31,2**32,2**32+1,target]) {
      const r=locate(id,n)
      assert.equal(r.slot*70000000+r.offset,n)
    }
    for(const n of [0,-1,1.1,target+1,NaN,Infinity])assert.throws(()=>locate(id,n))
  }
  assert.throws(()=>planFor('C'))
  assert.throws(()=>planFor('A',7000000000))
})

test('P9.A · offline recovery verifies every shard receipt and historical reference',()=>{
  const a=inventory('A')
  assert.equal(a.totals.documents,1600)
  assert.equal(a.totals.revisions,1920)
  assert.equal(a.totals.cipherBytes,a.totals.bytes+28*1920)
  assert.equal(a.shards.length,4)
  assert.equal(a.recovery.verified,480)
  assert.equal(a.recovery.peerReads,6)
  assert.equal(a.recovery.historicalChecks,8)
  assert.equal(a.denied,8)
  assert.equal(a.plan.gate,'OPEN')
  assert.ok(a.withinLocalTargets)
})

test('P9.A · signed manifests reject changed totals and an unrelated signing key',()=>{
  const signer=generateKeyPairSync('ed25519')
  const proof=certify({documents:50,root:digest('synthetic')},signer.privateKey)
  assert.equal(authenticate(proof,signer.publicKey).documents,50)
  assert.throws(()=>authenticate(proof,generateKeyPairSync('ed25519').publicKey))
  proof.value.documents++
  assert.throws(()=>authenticate(proof,signer.publicKey))
})

test('P9.A · wrong placement, incomplete inventory and damaged ciphertext cannot reconcile',t=>{
  const store=objects(':memory:'),key=randomBytes(32)
  t.after(()=>{store.close();key.fill(0)})
  const plan=planFor('A')
  const manifest={shard:0,documents:400,revisions:480,bytes:200,root:'invalid'}
  assert.throws(()=>reconcile(store,key,plan,manifest),/manifest/)
  store.put(seal(key,1,'north',1,1,Buffer.from('Synthetic cohort A / north / 1 / revision 1 / renewal')))
  assert.throws(()=>reconcile(store,key,plan,{...manifest,shard:1}),/Placement/)
  store.db.exec('UPDATE objects SET content=zeroblob(length(content))')
  assert.throws(()=>reconcile(store,key,plan,manifest),/authenticat/i)
})

test('P9.A · admin authentication, single worker and snapshot decisions cannot qualify a campaign',async t=>{
  const db=new DatabaseSync(':memory:')
  t.after(()=>db.close())
  const a=administration(db,{tenant:'north',mode:'Local'})
  await assert.rejects(a.rehearse(undefined,'campaignA'),{status:401})
  const session='Bearer '+a.login(a.code).token
  const pending=a.rehearse(session,'campaignA')
  await assert.rejects(a.rehearse(session,'campaignB'),{status:409})
  const r=await pending
  a.record('campaignA',6000,true)
  const m=a.access(session,'overview').metrics.find(x=>x.kind==='campaignA')
  assert.equal(m.state,'Pending')
  a.access(session,'decision',{kind:m.kind,snapshot:m.snapshot,decision:'Approved exception',reason:'Synthetic window only'})
  assert.equal(r.plan.qualified,false)
  a.access(session,'logout')
  await assert.rejects(a.rehearse(session,'noticeProof'),{status:401})
})

test('P9.B · second sample has independent keys, inventory, recovery and deferred qualification',()=>{
  const a=inventory('A'),b=inventory('B')
  assert.notEqual(a.verificationKey,b.verificationKey)
  assert.notEqual(a.signed.value.receipts[0].root,b.signed.value.receipts[0].root)
  assert.equal(b.totals.documents,2400)
  assert.equal(b.recovery.verified,720)
  assert.equal(b.plan.projection.costUSD,null)
  assert.equal(b.plan.gate,'DEFERRED')
  assert.equal(b.plan.qualified,false)
})

test('P9.B · historical references, first pages and full reprints survive relocation and signed export',async()=>{
  const m=await movement()
  assert.equal(m.move.replayed,1)
  assert.equal(m.verified,34)
  assert.equal(m.reprints,32)
  assert.equal(m.firstPages,32)
  assert.equal(m.pages,96)
  assert.match(m.originalRevision,/^[a-f0-9]{64}$/)
})

test('P9.B · neither a foreign partition nor re-signed wrong content can replace the original',()=>{
  const {privateKey,publicKey}=generateKeyPairSync('ed25519')
  const reference={id:1,version:1,sha256:digest('A'),size:1}
  const make=content=>certify({tenant:'north',rows:[{reference,content:Buffer.from(content).toString('base64')}]},privateKey)
  assert.equal(validateExport(make('A'),publicKey,[reference],'north')[0].bytes.toString(),'A')
  assert.throws(()=>validateExport(make('A'),publicKey,[reference],'south'))
  assert.throws(()=>validateExport(make('B'),publicKey,[reference],'north'))
  assert.throws(()=>validateExport(make('A'),publicKey,[{...reference,version:2}],'north'))
})

test('P4.2 · native evidence requires the correct issuer, filing, original pixels and revision',()=>{
  const scope={tenant:'north',customer:'CUST1001',document:'demo',revision:2,page:1}
  const lab=noticeLab()
  const {image,proof}=lab.issue(scope,{notice:'60 DAYS BEFORE RENEWAL',damage:true})
  const result=verifyNotice(image,scope,proof,lab.trust)
  assert.equal(result.raw,'?0 DAYS BEFORE RENEWAL')
  assert.equal(result.source,'60 DAYS BEFORE RENEWAL')
  assert.equal(result.manual,true)
  for(const change of [{tenant:'south'},{revision:1},{customer:'CUST1002'},{page:2},{document:'other'}])
    assert.equal(verifyNotice(image,{...scope,...change},proof,lab.trust).source,null)
  assert.equal(verifyNotice(image,scope,proof,noticeLab().trust).source,null)
  assert.equal(verifyNotice(image,scope,null,lab.trust).source,null)
  const different=lab.issue(scope,{notice:'61 DAYS BEFORE RENEWAL',damage:true})
  assert.equal(verifyNotice(different.image,scope,proof,lab.trust).source,null)
  proof.issued.value.printedNotice='70 DAYS BEFORE RENEWAL'
  assert.equal(verifyNotice(image,scope,proof,lab.trust).source,null)
})

test('P4.2 · original scan accuracy excludes all supplemental source records and recaptures',()=>{
  const r=scanAudit()
  assert.equal(r.n,400)
  assert.equal(r.recaptures,0)
  assert.equal(r.correct,360)
  assert.equal(r.needed,32)
  assert.equal(r.gate,'OPEN')
  assert.equal(r.supportedBySyntheticSource,40)
  for(const c of r.cohorts) {
    assert.equal(c.unchanged,true)
    assert.equal(c.correct,90)
    assert.ok(c.rows.every(row=>row.manual&&!row.secondHash))
  }
})
