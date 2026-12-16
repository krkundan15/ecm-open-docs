import { randomBytes, randomUUID } from 'node:crypto'
import { DatabaseSync } from 'node:sqlite'
import { mkdtempSync, unlinkSync, existsSync, rmdirSync } from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { digest } from '../documents.js'
import { intent } from '../renewal-intent.js'
import { check,objects,seal,unseal,keyRef,transaction } from './objects.js'

// Isolated local service. All identities, keys and failure controls belong to one rehearsal.
const roles={
  operator:['write','restore','queue','read'],reader:['read'],exporter:['export'],
  custodian:['hold','dispose'],keyAdmin:['rotate'],identityAdmin:['revoke']
}
const diskNames=['online','mirror','standby','control']
const tuple=r=>[r.tenant,r.id,r.version]
const ref=r=>keyRef(...tuple(r))
const hash=value=>digest(JSON.stringify(value))
export function rehearsal({clock=Date.now}={}) {
  const dir=mkdtempSync(join(tmpdir(),'contentdesk-failover-'))
  const path=name=>join(dir,name+'.sqlite')
  const stores=[objects(path('online')),objects(path('mirror')),objects(path('standby'))]
  const db=new DatabaseSync(path('control'))
  const keys=new Map([[1,randomBytes(32)]])
  const faults=new Set(),accounts=new Map(),sessions=new Map()
  let epoch=1,live=0,head='genesis',traffic=true
  db.exec(`
    CREATE TABLE events(seq INTEGER PRIMARY KEY,previous TEXT,payload TEXT,seal TEXT);
    CREATE TABLE jobs(tenant TEXT,kind TEXT,job TEXT,attempts INTEGER DEFAULT 0,done INTEGER DEFAULT 0,
      PRIMARY KEY(tenant,kind,job));
    CREATE TABLE effects(tenant TEXT,kind TEXT,job TEXT,PRIMARY KEY(tenant,kind,job));
    CREATE TABLE lookup(generation INTEGER,ref TEXT,sha TEXT,PRIMARY KEY(generation,ref));
  `)
  const faultsAllowed=['catalogue','queue','storage','key','model','primary','mirror','standby']
  function fail(name,on=true) {
    check(faultsAllowed.includes(name),'Unknown fault')
    if(on)faults.add(name)
    else faults.delete(name)
  }
  function requireUp(name) {check(!faults.has(name),name+' unavailable')}
  function issue(tenant,actor,role) {
    check(['north','south'].includes(tenant)&&Object.hasOwn(roles,role)&&typeof actor==='string'&&actor.length>0,'Invalid identity')
    const principal=JSON.stringify([tenant,actor])
    check(!accounts.has(principal),'Role already assigned')
    accounts.set(principal,role)
    const token=randomUUID()
    sessions.set(token,{principal,tenant,actor,role,expires:clock()+3600000})
    return token
  }
  let state={objects:new Map(),revoked:new Set(),held:new Set(),deleted:new Set()}
  function auth(token,action) {
    const a=sessions.get(token)
    check(a&&a.expires>clock()&&!state.revoked.has(a.principal)&&roles[a.role].includes(action),'Access denied')
    return a
  }
  function apply(s,event) {
    if(event.action==='ack')s.objects.set(ref(event),event)
    if(event.action==='revoke')s.revoked.add(event.principal)
    if(event.action==='hold')event.active?s.held.add(event.ref):s.held.delete(event.ref)
    if(event.action==='dispose')s.deleted.add(event.ref)
  }
  function append(event) {
    const payload=JSON.stringify({...event,at:clock()})
    const seal=hash([head,payload])
    db.prepare('INSERT INTO events(previous,payload,seal) VALUES(?,?,?)').run(head,payload,seal)
    head=seal
    apply(state,JSON.parse(payload))
  }
  function replay() {
    let previous='genesis'
    const result={objects:new Map(),revoked:new Set(),held:new Set(),deleted:new Set()}
    for(const row of db.prepare('SELECT * FROM events ORDER BY seq').iterate()) {
      check(row.previous===previous && hash([previous,row.payload])===row.seal,'Broken control journal')
      apply(result,JSON.parse(row.payload))
      previous=row.seal
    }
    check(previous===head,'Truncated control journal')
    return result
  }
  function verify(store,record) {
    requireUp('key');requireUp('storage')
    const row=store.get(...tuple(record))
    check(row && row.sha===record.sha && row.size===record.size,'Missing or altered receipt')
    return unseal(keys.get(row.epoch),row)
  }
  function save(token,id,version,bytes,{policy='zero',retentionMs=86400000}={}) {
    const {tenant,actor}=auth(token,'write')
    check(live===0&&traffic,'Writes fenced')
    requireUp('catalogue');requireUp('primary');requireUp('storage');requireUp('key')
    check(Number.isSafeInteger(id)&&id>0&&Number.isSafeInteger(version)&&version>0&&Buffer.isBuffer(bytes)&&
      bytes.length>0&&Number.isSafeInteger(retentionMs)&&retentionMs>0&&['zero','async'].includes(policy),'Invalid original')
    const name=keyRef(tenant,id,version)
    check(!state.objects.has(name) && (version===1||state.objects.has(keyRef(tenant,id,version-1))),'Revision conflict')
    const record=seal(keys.get(epoch),epoch,tenant,id,version,bytes)
    const committed=[]
    try {
      for(const index of policy==='zero'?[0,1]:[0]) {
        if(index===1)requireUp('mirror')
        const store=stores[index]
        store.put(record)
        committed.push(store)
        verify(store,record)
      }
      const receipt={tenant,id,version,actor,policy,receipt:randomUUID(),sha:record.sha,size:bytes.length,expiry:clock()+retentionMs}
      append({action:'ack',...receipt})
      return receipt
    } catch(error) {
      for(const store of committed)store.remove(tenant,id,version)
      throw error
    }
  }
  function resolve(token,action,id,version) {
    const {tenant}=auth(token,action)
    check(traffic,'Recovery isolation')
    requireUp('catalogue')
    requireUp(['primary','mirror','standby'][live])
    const name=keyRef(tenant,id,version)
    check(state.objects.has(name)&&!state.deleted.has(name),'Record unavailable')
    return state.objects.get(name)
  }
  function read(token,id,version) {return verify(stores[live],resolve(token,'read',id,version))}
  function exportOriginal(token,id,version) {
    const row=resolve(token,'export',id,version)
    const bytes=verify(stores[live],row)
    append({action:'export',ref:ref(row),actor:auth(token,'export').actor})
    return bytes
  }
  function hold(token,id,version,active) {
    const record=resolve(token,'hold',id,version)
    check(typeof active==='boolean','Explicit hold required')
    append({action:'hold',ref:ref(record),active,actor:auth(token,'hold').actor})
  }
  function dispose(token,id,version) {
    const record=resolve(token,'dispose',id,version)
    check(!state.held.has(ref(record))&&record.expiry<=clock(),'Preservation required')
    append({action:'dispose',ref:ref(record),actor:auth(token,'dispose').actor})
    // The offline replica is purged during recovery, before reads can resume.
    for(const store of stores.slice(0,2))store.remove(...tuple(record))
    db.prepare('DELETE FROM lookup WHERE ref=?').run(ref(record))
  }
  function revoke(token,actor) {
    const admin=auth(token,'revoke')
    const principal=JSON.stringify([admin.tenant,actor])
    check(accounts.has(principal),'Unknown principal')
    append({action:'revoke',principal,actor:admin.actor})
  }
  function rotate(token) {
    const {actor}=auth(token,'rotate')
    requireUp('key');requireUp('storage')
    check(traffic && live===0,'Writes fenced')
    const next=++epoch
    keys.set(next,randomBytes(32))
    for(const [i,store] of stores.entries()) {
      requireUp(['primary','mirror','standby'][i])
      transaction(store.db,()=>{
        for(const row of state.objects.values()) {
          if(!store.metadata(...tuple(row)))continue
          const bytes=verify(store,row)
          store.replace(seal(keys.get(next),next,...tuple(row),bytes))
          verify(store,row)
        }
      })
    }
    append({action:'rotation',actor,epoch:next})
    for(const [number,key] of keys)if(number!==next){key.fill(0);keys.delete(number)}
    return next
  }
  function replicate(token) {
    auth(token,'restore')
    requireUp('standby');requireUp('primary')
    check(live===0&&traffic,'Writes fenced')
    transaction(stores[2].db,()=>{
      for(const row of state.objects.values()) {
        if(state.deleted.has(ref(row))) { stores[2].remove(...tuple(row)); continue }
        verify(stores[0],row)
        if(!stores[2].metadata(...tuple(row)))stores[2].put(stores[0].get(...tuple(row)))
        verify(stores[2],row)
      }
    })
  }
  function recover(token,target) {
    const {actor}=auth(token,'restore')
    check(['mirror','standby'].includes(target),'Invalid recovery location')
    const start=performance.now()
    traffic=false
    requireUp('catalogue');requireUp(target);requireUp('storage');requireUp('key')
    const next=replay()
    const index=target==='mirror'?1:2
    const destination=stores[index]
    let restored=0,lossWindowMs=0
    const missing=[]
    for(const [name,row] of next.objects) {
      if(next.deleted.has(name)){destination.remove(...tuple(row));continue}
      if(!destination.metadata(...tuple(row))) {
        check(target==='standby'&&row.policy==='async','Acknowledged revision missing')
        missing.push(row.receipt)
        lossWindowMs=Math.max(lossWindowMs,clock()-row.at)
      } else {verify(destination,row);restored++}
    }
    check(destination.count()===restored,'Unexplained destination objects')
    check(lossWindowMs<=900000,'Standby loss window exceeded')
    const elapsedMs=performance.now()-start
    check(elapsedMs<=(index===1?900000:14400000),'Recovery time exceeded')
    state=next
    append({action:'recovery',actor,target,restored,missing,lossWindowMs})
    live=index
    traffic=true
    return {target,restored,missing,lossWindowMs,elapsedMs,holds:next.held.size,revocations:next.revoked.size,deletions:next.deleted.size}
  }
  function enqueue(token,kind,job) {
    const {tenant}=auth(token,'queue')
    requireUp('queue')
    check(['ETL','recognition','search'].includes(kind)&&typeof job==='string'&&job.length>0,'Invalid job')
    return db.prepare('INSERT OR IGNORE INTO jobs(tenant,kind,job) VALUES(?,?,?)').run(tenant,kind,job).changes
  }
  function work(token,limit,interrupt=false) {
    const {tenant}=auth(token,'queue')
    requireUp('queue')
    check(Number.isInteger(limit)&&limit>=1&&limit<=5,'Tenant batch limit exceeded')
    const rows=db.prepare('SELECT * FROM jobs WHERE tenant=? AND done=0 ORDER BY rowid LIMIT ?').all(tenant,limit)
    for(const {kind,job} of rows) {
      const args=[tenant,kind,job]
      db.prepare('UPDATE jobs SET attempts=attempts+1 WHERE tenant=? AND kind=? AND job=?').run(...args)
      db.prepare('INSERT OR IGNORE INTO effects VALUES(?,?,?)').run(...args)
      if(interrupt)throw Error('Interrupted after effect')
      db.prepare('UPDATE jobs SET done=1 WHERE tenant=? AND kind=? AND job=?').run(...args)
    }
    return rows.length
  }
  let generation=0
  const currentIndex=new Map()
  function search(token,id,version) {
    const row=resolve(token,'read',id,version)
    const selected=currentIndex.get(row.tenant)
    if(!selected)return false
    const match=db.prepare('SELECT sha FROM lookup WHERE generation=? AND ref=?').get(selected,ref(row))
    return match?.sha===row.sha
  }
  function rebuild(token,onProgress=()=>{}) {
    const {tenant}=auth(token,'queue')
    requireUp('queue')
    const next=++generation
    const pending=[...state.objects.values()].filter(row=>row.tenant===tenant&&!state.deleted.has(ref(row)))
    const count=transaction(db,()=>{
      for(const row of pending) {
        verify(stores[live],row)
        db.prepare('INSERT INTO lookup VALUES(?,?,?)').run(next,ref(row),row.sha)
        onProgress()
      }
      return pending.length
    })
    currentIndex.set(tenant,next)
    return count
  }
  function model(question) {
    return intent(question,faults.has('model')?{model:()=>{throw Error('Offline')}}:{})
  }
  function audit() {
    const current=replay()
    const jobs=db.prepare('SELECT count(*) AS jobs,coalesce(sum(attempts),0) AS attempts,coalesce(sum(done),0) AS completed FROM jobs').get()
    return {...jobs,effects:db.prepare('SELECT count(*) AS n FROM effects').get().n,receipts:current.objects.size,
      live,traffic,epoch,physical:stores.map(store=>store.count())}
  }
  function close() {
    for(const key of keys.values())key.fill(0)
    for(const store of stores)store.close()
    db.close()
    for(const name of diskNames)for(const suffix of ['','-journal','-shm','-wal']) {
      const file=path(name)+suffix
      if(existsSync(file))unlinkSync(file)
    }
    rmdirSync(dir)
  }
  return {issue,fail,save,read,search,exportOriginal,rotate,replicate,recover,hold,dispose,revoke,enqueue,work,rebuild,model,audit,close,
    injectCorruption(target) {
      if(target==='control')db.exec('DELETE FROM events WHERE seq=(SELECT max(seq) FROM events)')
      else stores[target==='mirror'?1:2].db.exec('UPDATE objects SET content=zeroblob(length(content))')
    }}
}
