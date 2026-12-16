import { mkdtempSync, statfsSync, statSync, unlinkSync, rmdirSync, existsSync, copyFileSync } from 'node:fs'
import { randomBytes } from 'node:crypto'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { objects,transaction,seal,unseal,check } from '../apps/api/operations/objects.js'
import { distribution,meetsTarget,meter } from '../apps/api/operations/metrics.js'
import { digest } from '../apps/api/documents.js'

const original=(tenant,id,v)=>Buffer.from('Synthetic renewal / '+tenant+' / '+id+' / revision '+v+' / written notice')
export function volume(total=1000000,{restore=false}={}) {
  check(Number.isSafeInteger(total)&&total>=4&&total%4===0&&total<=1000000,'Invalid population')
  const disk=statfsSync(tmpdir())
  check(disk.bavail*disk.bsize>total*(restore?768:512)+256000000,'Insufficient temporary storage')
  const dir=mkdtempSync(join(tmpdir(),'contentdesk-operations-'))
  const path=join(dir,'volume.sqlite')
  const backup=join(dir,'backup.sqlite'),destination=join(dir,'restore.sqlite')
  const key=randomBytes(32)
  const start=performance.now()
  let store
  try {
    store=objects(path)
    const perTenant=total/4
    for(const tenant of ['north','south'])for(let base=0;base<perTenant;base+=5000) {
      transaction(store.db,()=>{
        for(let id=base+1;id<=Math.min(base+5000,perTenant);id++)for(const v of [1,2])
          store.put(seal(key,1,tenant,id,v,original(tenant,id,v)))
      })
    }
    store.close()
    store=undefined
    const fileBytes=statSync(path).size
    const writeMs=performance.now()-start
    if(restore) {
      copyFileSync(path,backup)
      unlinkSync(path)
      copyFileSync(backup,destination)
    }
    store=objects(restore?destination:path,true)
    const inventory=store.db.prepare(`SELECT count(*) AS objects,sum(size) AS bytes,
      sum(length(content)) AS encryptedBytes, count(distinct tenant) AS tenants,
      sum(version=1) AS documents FROM objects`).get()
    check(inventory.objects===total && inventory.documents===total/2 && inventory.tenants===2,'Inventory mismatch')
    let verified=0
    for(const row of store.db.prepare('SELECT * FROM objects ORDER BY tenant,id,version').iterate()) {
      const tenant=verified<total/2?'north':'south', id=1+Math.floor(verified/2)%perTenant, v=verified%2+1
      check(row.tenant===tenant && row.id===id && row.version===v &&
        unseal(key,row).equals(original(tenant,id,v)),'Unexpected revision')
      verified++
    }
    check(verified===total,'Incomplete physical scan')
    const recovery=restore?{restored:verified,ms:performance.now()-start-writeMs,mode:'Offline backup and verified restore on one host'}:null
    const cohorts=[]
    for(const tenant of ['north','south']) {
      const metadata=[],read=[]
      const n=Math.min(5000,perTenant)
      for(let i=0;i<n;i++) {
        const id=1+((i*7919)%perTenant)
        const expected=digest(original(tenant,id,2))
        let t=performance.now()
        check(store.metadata(tenant,id,2).sha===expected,'Incorrect metadata')
        metadata.push(performance.now()-t)
        t=performance.now()
        const bytes=unseal(key,store.get(tenant,id,2))
        check(digest(bytes)===expected,'Incorrect read')
        read.push(performance.now()-t)
      }
      const meta=distribution(metadata),delivery=distribution(read)
      cohorts.push({tenant,metadata:meta,delivery,withinLocalTargets:meetsTarget(meta,delivery)})
    }
    return {inventory:{...inventory,versions:verified,verified,fileBytes,pages:0,derivatives:0},
      cohorts,writeMs,recovery,elapsedMs:performance.now()-start,gate:'OPEN',environment:'Local SQLite · synthetic text revisions',
      costs:meter({reads:verified,bytes:inventory.bytes}),monthObserved:false}
  } finally {
    store?.close()
    key.fill(0)
    for(const file of [path,backup,destination])for(const suffix of ['','-journal','-shm','-wal'])if(existsSync(file+suffix))unlinkSync(file+suffix)
    rmdirSync(dir)
  }
}
if(import.meta.main)console.log(JSON.stringify(volume(1000000,{restore:process.argv.includes('--restore')})))
