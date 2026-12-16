import assert from 'node:assert/strict'
import { randomBytes } from 'node:crypto'
import { mkdtempSync,rmSync } from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { digest,repository } from '../documents.js'
import { sqlite } from '../sqlite.js'
import { protect,restore } from '../recovery.js'
import { fleet } from './cells.js'
import { check } from './objects.js'
import { protocol,evaluate } from './comparison.js'

const customer='CUST1001',id='ecc80000-0000-4000-8000-000000000008'
const now=()=>performance.now()
const p99=a=>a.toSorted((x,y)=>x-y)[Math.ceil(a.length*.99)-1]
const client=(store,options={})=>repository(store,'lab',[customer],{actor:'reviewer',...options})
const ref=i=>({report:'ISSUE',month:'2026-11',generation:1,account:'A-'+i})
const body=(i,v)=>Buffer.from('Synthetic renewal '+i+' revision '+v)
export function issue(n) {
  const controls=[],pages=[]
  for(let i=1;i<=n;i++) {
    const member={statement:'R-'+i,account:'A-'+i}
    controls.push({...member,count:3,cents:300*i+6})
    for(const number of [3,1,2])pages.push({...member,number,cents:100*i+number,text:'Synthetic line '+i+' / '+number})
  }
  return {report:'ISSUE',month:'2026-11',generation:1,totalCents:150*n*(n+1)+6*n,
    layout:{heading:'Synthetic issue',overlay:'Issued copy',font:'Test Sans'},controls,pages}
}
// Independent golden output assembled from the published line-data contract.
function golden(i,p) {
  return ['Synthetic issue','2026-11','R-'+i,'A-'+i,'Page '+p+' of 3',
    'Synthetic line '+i+' / '+p,'Amount in cents '+(100*i+p),'Issued copy','Typeface Test Sans'].join('\n')
}
function checkPrint(w,i) {
  const expected=Buffer.from([1,2,3].map(p=>golden(i,p)).join('\f'))
  const actual=w.reprint(customer,ref(i))
  check(actual.bytes.equals(expected)&&actual.sha256===digest(expected),'Reprint differs from reference')
  return actual
}
async function working(store) {
  const repo=client(store),w=repo.workflows
  const input={id,base:0,title:'Renewal attachment',filename:'annex.txt',category:'Legal'}
  const first=await repo.save(customer,input,body(1,1))
  const cursor=w.checkout(customer,'AGR-8',0)
  assert.throws(()=>client(store,{actor:'other'}).workflows.checkout(customer,'AGR-8',0),{status:409})
  const edit=await w.edit(customer,'AGR-8',cursor,{title:'Agreement',folder:'Contracts',
    body:'Synthetic agreement',parts:[{id,version:1}]})
  await w.release(customer,'AGR-8',edit)
  await repo.save(customer,{...input,base:1},body(1,2))
  const pinned=(await w.agreement(customer,'AGR-8',1)).parts[0]
  check(pinned.receiptId===first.receiptId&&pinned.sha256===first.sha256,'Relationship moved')
  const denied=client(store,{authorise:r=>r.id!==id})
  await assert.rejects(denied.read(customer,id,1),{status:404})
  await assert.rejects(denied.workflows.agreement(customer,'AGR-8'),{status:404})
  assert.equal((await denied.list(customer)).length,0)
  const events=store.entries('lab#'+customer,'outbox')
  const delivered=new Map()
  for(const event of [...events,...events])if(!delivered.has(event.eventId))delivered.set(event.eventId,event.receiptId)
  check(events.length===2&&delivered.size===2&&new Set(delivered.values()).size===2,'Subscription receipt mismatch')
  return {revisions:2,linkedRevision:pinned.version,events:delivered.size,checkoutConflict:true,aclDenied:true}
}

async function restoreArchive(store,n) {
  const key=randomBytes(32)
  const dir=mkdtempSync(join(tmpdir(),'contentdesk-readiness-'))
  const file=join(dir,'restored.sqlite')
  let recovered
  try {
    const snapshot=await protect(store,key)
    const start=now()
    await restore(snapshot,key,file)
    recovered=sqlite(file,{phase2:true})
    const repo=client(recovered)
    for(let i=1;i<=n;i++)checkPrint(repo.workflows,i)
    const old=await repo.workflows.agreement(customer,'AGR-8',1)
    check(old.parts[0].sha256===digest(body(1,1)),'Restored relationship drift')
    for(const v of [1,2])check((await repo.read(customer,id,v)).bytes.equals(body(1,v)),'Restore mismatch')
    const ms=now()-start
    const w=repo.workflows
    w.expireReport(customer,ref(1))
    checkPrint(w,1)
    assert.throws(()=>w.reprint(customer,ref(2)),{status:404})
    w.holdStatement(customer,ref(1),false)
    assert.throws(()=>w.reprint(customer,ref(1)),{status:404})
    return ms
  } finally {
    recovered?.close()
    key.fill(0)
    rmSync(dir,{recursive:true,force:true})
  }
}

export async function trial(plan,mode) {
  const store=sqlite(':memory:',{phase2:true})
  let f
  try {
    const work=await working(store)
    const w=client(store).workflows
    const input=issue(plan.statements)
    const start=now()
    const receipt=await w.sealReport(customer,input)
    const ingestionMs=now()-start
    assert.equal(receipt.statements,plan.statements)
    assert.equal(receipt.pageCount,plan.statements*3)
    assert.equal(receipt.totalCents,input.totalCents)
    assert.deepEqual(await w.sealReport(customer,input),receipt)
    const viewer=client(store,{authorise:r=>r.action==='reprint'&&r.context?.account==='A-1'}).workflows
    assert.throws(()=>viewer.reprint(customer,ref(2),1),{status:404})
    assert.equal(viewer.reprint(customer,ref(1),1).bytes.toString(),golden(1,1))
    f=fleet()
    const a=f.access('north',0),lease=a.current()
    f.batch(()=>{
      for(let i=1;i<=plan.requests;i++)a.write(lease,i,1,body(i,1),{restricted:i===plan.requests})
      a.drain()
    })
    assert.throws(()=>a.read(plan.requests,1),/Unavailable/)
    const hits=f.search('north','renewal')
    check(!hits.partial && hits.hits.length===25&&hits.hits.every(r=>r.id!==plan.requests),'Search isolation')
    if(mode==='warm') {
      for(let i=1;i<plan.requests;i++)a.read(i,1)
      for(let i=1;i<=plan.statements;i++)w.reprint(customer,ref(i),1)
    }
    const native=[],verified=[],pages=[],verifiedPages=[]
    const move=f.move(lease,1,()=>{
      for(let i=0;i<plan.requests;i++) {
        const doc=1+(i*17)%(plan.requests-1),member=1+i%plan.statements
        const expected=body(doc,1),expectedPage=Buffer.from(golden(member,1))
        const t=now()
        const data=a.read(doc,1)
        native.push(now()-t)
        check(data.equals(expected)&&digest(data)===digest(expected),'Verified retrieval mismatch')
        verified.push(now()-t)
        const p=now()
        const page=w.reprint(customer,ref(member),1)
        pages.push(now()-p)
        check(page.bytes.equals(expectedPage)&&digest(expectedPage)===page.sha256,'Page mismatch')
        verifiedPages.push(now()-p)
        if(i===49)a.write(lease,1,2,body(1,2))
      }
    })
    check(move.replayed===1&&a.read(1,2).equals(body(1,2)),'Migration lost delta')
    for(let i=1;i<=plan.statements;i++)checkPrint(w,i)
    w.holdStatement(customer,ref(1),true)
    const recoveryMs=await restoreArchive(store,plan.statements)
    const zone=f.loseZone(1)
    check(a.read(1,1).equals(body(1,1))&&zone.verified===plan.requests+1,'Mirror failed')
    return {plan:plan.hash,work,requests:verified.length,statements:receipt.statements,pages:receipt.pageCount,
      cents:receipt.totalCents,errors:0,reconciled:true,render:'Exact synthetic line data',nativeReadP99:p99(native),
      readP99:p99(verified),nativePageP99:p99(pages),pageP99:p99(verifiedPages),recoveryMs,
      zoneMs:zone.ms,ingestionMs,statementsPerHour:receipt.statements*3600000/ingestionMs}
  } finally {f?.close();store.close()}
}

export async function joint() {
  const f=fleet(),store=sqlite(':memory:',{phase2:true})
  try {
    const a=f.access('north',0),peer=f.access('south',3),old=a.current()
    const ledger=[],timeline=[]
    const start=now()
    const log=step=>timeline.push({step,ms:now()-start})
    const put=(lease,id,v,bytes,kind='text')=>{
      const r=a.write(lease,id,v,bytes,{kind})
      ledger.push({...r,bytes})
    }
    function reconcile() {
      for(const r of ledger) {
        const current=a.metadata(r.id,r.version)
        check(current.evidence===r.evidence&&a.read(r.id,r.version).equals(r.bytes),'Unreconciled revision')
      }
      check(f.inventory().reduce((s,r)=>s+r.revisions,0)===ledger.length+2,'Duplicate or missing revision')
    }
    const w=client(store).workflows
    const input=issue(32)
    const affected=f.access('north',2)
    f.batch(()=>{
      peer.write(peer.current(),1,1,body(90,1))
      affected.write(affected.current(),1,1,body(91,1))
      affected.drain()
      for(let i=1;i<=32;i++)put(old,i,1,body(i,1))
      a.drain()
    })
    reconcile()
    log('Read-only comparison verified')
    f.isolate(2)
    assert.throws(()=>f.access('north',2).read(1,1),/isolated/)
    const receipt=await w.sealReport(customer,input)
    const reads=[],archive=[]
    const forward=f.move(old,1,()=>{
      f.batch(()=>{
        for(let i=1;i<=32;i++) {
          const t=now()
          check(a.read(i,1).equals(body(i,1)),'Interactive mismatch')
          reads.push(now()-t)
          const p=now()
          const statement=checkPrint(w,i)
          archive.push(now()-p)
          put(old,100+i,1,statement.bytes,'report')
          check(peer.read(1,1).equals(body(90,1)),'Peer unavailable')
        }
        put(old,1,2,body(1,2))
        a.drain()
      })
      check(f.search('north','renewal').partial,'Missing impaired cell marker')
      log('Nightly reports and changes recorded while cell 3 was isolated')
    },()=>{
      assert.throws(()=>a.write(old,2,2,body(2,2)),/frozen/)
      log('Source frozen for final reconciliation')
    })
    const destination=a.current()
    assert.throws(()=>a.write(old,2,2,body(2,2)),/fenced/)
    reconcile()
    log('Destination authoritative after replay')
    put(destination,1,3,body(1,3))
    log('New destination revision accepted')
    const reverse=f.move(destination,0,()=>{
      put(destination,2,2,body(2,2))
    },()=>{
      assert.throws(()=>a.write(destination,1,4,body(1,4)),/frozen/)
      log('Destination frozen for reverse replay')
    },{reverse:true})
    for(const stale of [old,destination])assert.throws(()=>a.write(stale,1,4,body(1,4)),/fenced/)
    reconcile()
    check(a.current().owner===old.owner && a.current().g===3,'Wrong authority')
    f.isolate(2,false)
    check(affected.read(1,1).equals(body(91,1)),'Isolated tenant changed')
    check(!f.search('north','renewal').partial,'Incomplete post-reversal search')
    log('Source restored with all revisions verified')
    const originalReprint=a.read(101,1).toString().split('\f')
    const proof={issued:[1,2,3].map(p=>golden(1,p)),restored:originalReprint}
    assert.deepEqual(proof.issued,proof.restored)
    return {forward,reverse,timeline,proof,verified:ledger.length,statements:receipt.statements,pages:receipt.pageCount,
      finalGeneration:a.current().g,interactiveP99:p99(reads),reprintP99:p99(archive),peerReads:reads.length,
      missing:0,duplicate:0,authority:'Source',staleWritersDenied:true}
  } finally {f.close();store.close()}
}

export async function readiness(pairs=2) {
  const plan=protocol(pairs),rows=[]
  for(const spec of plan.schedule) {
    const row={...spec}
    for(const arm of spec.order)row[arm]=await trial(plan,spec.mode)
    rows.push(row)
  }
  const assessment=evaluate(plan,rows)
  return {plan,rows,assessment,cutover:await joint()}
}
