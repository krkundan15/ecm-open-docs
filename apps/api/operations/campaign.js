import { generateKeyPairSync } from 'node:crypto'
import { repository,digest } from '../documents.js'
import { sqlite } from '../sqlite.js'
import { issue,readiness } from './readiness.js'
import { capacity } from './capacity.js'
import { drill } from './drill.js'
import { check } from './objects.js'
import { fleet } from './cells.js'
import { inventory,certify,authenticate } from './inventory.js'

// Import only the independently expected references in their original order.
// Keep the signer, expected references and destination scope outside the package.
export function validateExport(bundle,trust,expected,tenant) {
  const {value}=bundle
  authenticate(bundle,trust)
  check(value.tenant===tenant&&value.rows.length===expected.length,'Package scope or count changed')
  return value.rows.map(({reference,content},i)=>{
    check(JSON.stringify(reference)===JSON.stringify(expected[i]),'Unexpected citation')
    const bytes=Buffer.from(content,'base64')
    check(bytes.length===reference.size&&digest(bytes)===reference.sha256,'Export bytes changed')
    return {reference,bytes}
  })
}

export async function movement() {
  const tenant='north',customer='CUST1001'
  const ref=i=>({report:'ISSUE',month:'2026-11',generation:1,account:'A-'+i})
  const db=sqlite(':memory:',{phase2:true})
  const primary=fleet()
  let destination
  try {
    const w=repository(db,'campaign',[customer]).workflows
    const batch=await w.sealReport(customer,issue(32))
    const a=primary.access(tenant,0),old=a.current()
    const references=[],firstPages=[]
    primary.batch(()=>{
      for(let i=1;i<=32;i++) {
        const statement=w.reprint(customer,ref(i))
        firstPages.push(w.reprint(customer,ref(i),1).sha256)
        references.push(a.write(old,i,1,statement.bytes,{kind:'report'}))
      }
      references.push(a.write(old,33,1,Buffer.from('Synthetic agreement')))
      a.drain()
    })
    const move=primary.move(old,1,()=>{
      references.push(a.write(old,33,2,Buffer.from('Synthetic amendment')))
    })
    const rows=references.map(reference=>{
      const {id,version,evidence}=reference
      check(a.metadata(id,version).evidence===evidence,'Citation changed after move')
      return {reference,content:a.read(id,version).toString('base64')}
    })
    const {privateKey,publicKey}=generateKeyPairSync('ed25519')
    const serialized=JSON.stringify(certify({tenant,rows},privateKey))
    const decoded=validateExport(JSON.parse(serialized),publicKey,references,tenant)
    destination=fleet()
    const b=destination.access(tenant,0)
    destination.batch(()=>{
      for(const {reference:r,bytes} of decoded) {
        const saved=b.write(b.current(),r.id,r.version,bytes,{kind:r.id===33?'text':'report'})
        check(saved.evidence===r.evidence,'Reimport changed evidence')
      }
      b.drain()
    })
    let pages=0,first=0
    for(const {reference:r,bytes} of decoded) {
      const restored=b.read(r.id,r.version)
      check(restored.equals(bytes),'Restored citation mismatch')
      if(r.id===33)continue
      const parts=restored.toString().split('\f')
      check(parts.length===3&&digest(parts[0])===firstPages[r.id-1],'First page differs')
      check(restored.equals(w.reprint(customer,ref(r.id)).bytes),'Reprint mismatch')
      pages+=parts.length
      first++
    }
    check(pages===batch.pageCount&&first===batch.statements,'Report discrepancy')
    return {move,exportHash:digest(serialized),exportBytes:Buffer.byteLength(serialized),
      verified:decoded.length,firstPages:first,reprints:first,pages,originalRevision:references[32].evidence}
  } finally {destination?.close();primary.close();db.close()}
}

export async function campaign(id,extended=false) {
  const result=inventory(id,extended)
  if(id==='B')result.movement=await movement()
  // These are bounded companion drills. Their populations are never added
  // to the physical inventory or presented as a run on the full target.
  if(extended) {
    const operations=drill()
    const mixed=capacity()
    const controls=await readiness()
    check(mixed.withinTargets&&!controls.assessment.eligible,'Unexpected companion result')
    result.controls={operations,cohorts:mixed.cohorts,nightly:mixed.nightly,
      selfComparison:controls.assessment,cutover:controls.cutover,plan:controls.plan,observations:controls.rows}
  }
  return result
}
