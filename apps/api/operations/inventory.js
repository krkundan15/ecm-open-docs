import { createHash,generateKeyPairSync,randomBytes,sign,verify } from 'node:crypto'
import { copyFileSync,mkdtempSync,rmSync,statSync,statfsSync,unlinkSync } from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { digest } from '../documents.js'
import { check,objects,seal,unseal,transaction } from './objects.js'
import { distribution } from './metrics.js'
import { locate,planFor,routing } from './campaign-plan.js'

const tenants=['north','south']
const now=()=>performance.now()
const encoded=value=>Buffer.from(JSON.stringify(value))
export function certify(value,privateKey) {
  return {value,signature:sign(null,encoded(value),privateKey).toString('base64')}
}
export function authenticate(receipt,publicKey) {
  check(verify(null,encoded(receipt.value),publicKey,Buffer.from(receipt.signature,'base64')),'Manifest authentication failed')
  return receipt.value
}
function recordHash(hash,row) {
  hash.update(JSON.stringify([row.tenant,row.id,row.version,row.sha,row.size])+'\n')
}
const versions=j=>j%20===0?4:j%10===0?2:1
function sample(plan,i) {
  const span=plan.target-1,den=plan.documents-1
  return 1+i*Math.floor(span/den)+Math.floor(i*(span%den)/den)
}
function original(id,tenant,n,v) {
  return Buffer.from('Synthetic cohort '+id+' / '+tenant+' / '+n+' / revision '+v+' / renewal')
}
function fill(store,key,plan,shard) {
  const hash=createHash('sha256'),n=plan.documents/8
  let bytes=0,revisions=0
  for(const [t,tenant] of tenants.entries())for(let base=0;base<n;base+=4096)transaction(store.db,()=>{
    for(let j=base;j<Math.min(base+4096,n);j++) {
      const id=sample(plan,4*(t*n+j)+shard)
      for(let v=1;v<=versions((2*shard+t)*n+j);v++) {
        const raw=original(plan.id,tenant,id,v)
        const row=seal(key,1,tenant,id,v,raw)
        recordHash(hash,row)
        store.put(row)
        bytes+=raw.length
        revisions++
      }
    }
  })
  return {shard,bytes,revisions,documents:2*n,root:hash.digest('hex')}
}

// Reconcile by physical key order after closing and reopening the database.
// Independently count histories, verify every payload and reconstruct placement.
export function reconcile(store,key,plan,manifest) {
  const hash=createHash('sha256')
  const histogram={1:0,2:0,4:0}
  let revisions=0,documents=0,bytes=0,cipherBytes=0,previous='',last=0
  const slots=new Set()
  for(const row of store.db.prepare('SELECT * FROM objects ORDER BY tenant,id,version').iterate()) {
    const name=row.tenant+'/'+row.id
    if(name!==previous) {
      if(previous)histogram[last]++
      const expected=1+Number(BigInt(documents*4+manifest.shard)*BigInt(plan.target-1)/BigInt(plan.documents-1))
      check(row.tenant===(documents<plan.documents/8?'north':'south')&&row.id===expected,'Placement mismatch')
      check(row.version===1,'Missing first revision')
      slots.add(locate(plan.id,row.id).slot)
      documents++
      previous=name
      last=0
    }
    check(row.version===last+1&&row.epoch===1,'Revision gap')
    const data=unseal(key,row)
    check(data.equals(original(plan.id,row.tenant,row.id,row.version)),'Original mismatch')
    last=row.version
    bytes+=row.size
    cipherBytes+=row.content.length
    revisions++
    recordHash(hash,row)
  }
  if(previous)histogram[last]++
  check(documents===manifest.documents && revisions===manifest.revisions && bytes===manifest.bytes &&
    hash.digest('hex')===manifest.root,'Unreconciled manifest')
  check(histogram[1]+histogram[2]+histogram[4]===documents,'Unexpected histories')
  return {documents,revisions,bytes,cipherBytes,histogram,slots:slots.size}
}
function serve(store,key,scope,citation) {
  check(scope===citation.tenant,'Tenant denied')
  const row=store.get(scope,citation.id,citation.version)
  check(row?.sha===citation.sha,'Unverified citation')
  return unseal(key,row)
}
export function inventory(id,extended=false) {
  const plan=planFor(id,extended)
  check(plan.documents%40===0,'Invalid distribution')
  const disk=statfsSync(tmpdir())
  check(disk.bavail*disk.bsize>plan.documents*768+128000000,'Insufficient local storage')
  const dir=mkdtempSync(join(tmpdir(),'contentdesk-inventory-'))
  const run=now(),keys=Array.from({length:4},()=>randomBytes(32))
  const {privateKey,publicKey}=generateKeyPairSync('ed25519')
  const paths=keys.map((_,i)=>join(dir,'shard-'+i+'.db'))
  const receipts=[],reports=[],stores=[]
  const n=plan.documents/8
  try {
    for(let s=0;s<4;s++) {
      const store=objects(paths[s])
      try {receipts.push(fill(store,keys[s],plan,s))}finally{store.close()}
    }
    const writeMs=now()-run
    const signed=certify({id,target:plan.target,documents:plan.documents,receipts},privateKey)
    const trusted=authenticate(signed,publicKey)
    const reads={north:[],south:[]},proofs=[]
    let denied=0
    for(const m of trusted.receipts) {
      const s=m.shard
      const store=objects(paths[s],true)
      stores.push(store)
      const result=reconcile(store,keys[s],plan,m)
      reports.push({...result,shard:s,diskBytes:statSync(paths[s]).size})
      for(const [t,tenant] of tenants.entries()) {
        for(let k=0;k<(extended?1000:50);k++) {
          // Nine in ten requests hit a concentrated working set.
          const j=k%10===0?(k*71)%n:k%20
          const number=sample(plan,(t*n+j)*4+s)
          const version=k%3===0?1:versions((2*s+t)*n+j)
          const expected=original(id,tenant,number,version)
          const citation={tenant,id:number,version,sha:digest(expected)}
          const start=now()
          const bytes=serve(store,keys[s],tenant,citation)
          reads[tenant].push(now()-start)
          check(bytes.equals(expected),'Read mismatch')
          if(k===0) {
            try {serve(store,keys[s],tenants[1-t],citation)}catch(e){
              if(e.message!=='Tenant denied')throw e
              denied++
            }
            const historyIndex=(20-((2*s+t)*n)%20)%20
            const historicalId=sample(plan,(t*n+historyIndex)*4+s)
            proofs.push({shard:s,citation:{tenant,id:historicalId,version:1,sha:digest(original(id,tenant,historicalId,1))}})
          }
        }
      }
    }
    check(denied===8,'Permission failure')
    const failed=id==='A'?0:3
    const backup=join(dir,'snapshot.db'),restored=join(dir,'replacement.db')
    stores[failed].close()
    stores[failed]=null
    copyFileSync(paths[failed],backup)
    unlinkSync(paths[failed])
    const recoveryStart=now()
    let peerReads=0
    for(const {shard,citation} of proofs)if(shard!==failed) {
      serve(stores[shard],keys[shard],citation.tenant,citation)
      peerReads++
    }
    copyFileSync(backup,restored)
    const target=objects(restored,true)
    stores[failed]=target
    const recovery=reconcile(target,keys[failed],plan,trusted.receipts[failed])
    const restoreMs=now()-recoveryStart
    for(const {shard,citation} of proofs)serve(stores[shard],keys[shard],citation.tenant,citation)
    const sum=field=>reports.reduce((a,r)=>a+r[field],0)
    const totals=Object.fromEntries(['documents','revisions','bytes','cipherBytes','diskBytes'].map(k=>[k,sum(k)]))
    check(totals.documents===plan.documents&&totals.revisions===plan.documents*1.2,'Volume mismatch')
    for(const [size,portion] of [[1,.9],[2,.05],[4,.05]])check(
      reports.reduce((sum,r)=>sum+r.histogram[size],0)===plan.documents*portion,'History distribution mismatch')
    const cohorts=tenants.map(t=>({tenant:t,...distribution(reads[t])}))
    const withinLocalTargets=cohorts.every(c=>c.p99ms<=5000&&c.success===1)&&restoreMs<=900000
    return {plan,route:routing(id),signed,verificationKey:publicKey.export({format:'der',type:'spki'}).toString('base64'),
      totals,shards:reports,cohorts,denied,writeMs,revisionsPerSecond:totals.revisions*1000/writeMs,withinLocalTargets,
      recovery:{shard:failed,verified:recovery.revisions,peerReads,restoreMs,bytesPerSecond:recovery.bytes*1000/restoreMs,
        historicalChecks:proofs.length},elapsedMs:now()-run}
  } finally {
    for(const store of stores)store?.close()
    for(const key of keys)key.fill(0)
    rmSync(dir,{recursive:true,force:true})
  }
}
