import { DatabaseSync } from 'node:sqlite'
import { mkdtempSync,rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { randomBytes } from 'node:crypto'
import { check,seal,unseal,transaction } from './objects.js'
import { digest } from '../documents.js'
import { recognise } from '../recognition.js'

const cells=[0,1,2,3]
const tenants=['north','south']
const part=(tenant,shard)=>tenant+'-'+shard
const ddl='(p TEXT,id INTEGER,v INTEGER,sha TEXT,size INTEGER,content BLOB,ref TEXT UNIQUE,restricted INTEGER,kind TEXT,available REAL,PRIMARY KEY(p,id,v))'
const reference=r=>digest(JSON.stringify([r.p,r.id,r.v,r.sha,r.restricted,r.kind,r.size]))
const identity=r=>({id:r.id,version:r.v,evidence:r.ref,sha256:r.sha,size:r.size})
const decode=(key,r)=>{
  check(r && reference(r)===r.ref,'Invalid receipt')
  return unseal(key,{tenant:r.p,id:r.id,version:r.v,sha:r.sha,size:r.size,content:r.content})
}

// Single coordinator for a disposable lab. Attached databases let one synchronous
// transaction fence the old lease and reconcile both zones before switching.
export function fleet({clock=()=>performance.now(),maxPending=5000}={}) {
  const dir=mkdtempSync(join(tmpdir(),'contentdesk-cells-'))
  const db=new DatabaseSync(join(dir,'routes.db'))
  const keys=cells.map(()=>randomBytes(32))
  const isolated=new Set(),secondary=new Set()
  const frozen=new Set()
  const statements=new Map()
  function sql(query) {
    if(!statements.has(query))statements.set(query,db.prepare(query))
    return statements.get(query)
  }
  function close() {
    for(const key of keys)key.fill(0)
    db.close()
    rmSync(dir,{recursive:true,force:true})
  }
  try {
    db.exec(`CREATE TABLE routes(p TEXT PRIMARY KEY,owner INTEGER,g INTEGER);
      CREATE TABLE receipts(p TEXT,id INTEGER,v INTEGER,ref TEXT UNIQUE,PRIMARY KEY(p,id,v))`)
    for(const c of cells) {
      for(const zone of ['a','b']) {
        const name=zone+c
        db.prepare('ATTACH DATABASE ? AS '+name).run(join(dir,name+'.db'))
        db.exec('CREATE TABLE '+name+'.docs'+ddl)
      }
      db.exec(`CREATE TABLE a${c}.idx(p TEXT,id INTEGER,v INTEGER,body TEXT,ready REAL,PRIMARY KEY(p,id,v))`)
      for(const tenant of tenants)sql('INSERT INTO routes VALUES(?,?,1)').run(part(tenant,c),c)
    }
  } catch(error){close();throw error}
  const atomic=fn=>db.isTransaction?fn():transaction(db,fn)
  function route(p) {
    const r=sql('SELECT * FROM routes WHERE p=?').get(p)
    check(r,'Unknown partition')
    return r
  }
  function active(c,write=false) {
    check(cells.includes(c)&&!isolated.has(c),'Cell isolated')
    if(write)check(!secondary.has(c),'Second copy unavailable')
    return (secondary.has(c)?'b':'a')+c
  }
  function lease(p,expected) {
    const r=route(p)
    check(expected?.p===p&&expected.owner===r.owner&&expected.g===r.g,'Writer fenced')
    active(r.owner,true)
    return r.owner
  }
  const countPending=(c,p)=>sql(`SELECT count(*) n FROM a${c}.docs d LEFT JOIN a${c}.idx i USING(p,id,v)
      WHERE d.p=? AND i.ready IS NULL`).get(p).n
  function record(c,row,bytes) {
    const material=seal(keys[c],1,row.p,row.id,row.v,bytes)
    for(const z of ['a','b']) {
      const name=z+c
      sql('INSERT INTO '+name+'.docs VALUES(?,?,?,?,?,?,?,?,?,?)')
        .run(row.p,row.id,row.v,material.sha,material.size,material.content,row.ref,row.restricted,row.kind,row.available)
      const saved=sql('SELECT * FROM '+name+'.docs WHERE ref=?').get(row.ref)
      check(decode(keys[c],saved).equals(bytes),'Copy mismatch')
    }
  }
  function index(c,p,limit=10000) {
    active(c,true)
    const rows=sql(`SELECT d.* FROM a${c}.docs d LEFT JOIN a${c}.idx i USING(p,id,v)
      WHERE d.p=? AND i.ready IS NULL ORDER BY d.available LIMIT ?`).all(p,limit)
    const delays=[]
    for(const r of rows) {
      const data=decode(keys[c],r)
      const body=r.kind==='scan'?null:data.toString('utf8').toLowerCase()
      const ready=clock()
      sql('INSERT INTO a'+c+'.idx VALUES(?,?,?,?,?)').run(r.p,r.id,r.v,body,ready)
      if(body!==null)delays.push(ready-r.available)
    }
    return delays
  }
  function access(tenant,shard) {
    check(tenants.includes(tenant)&&cells.includes(shard),'Invalid scope')
    const p=part(tenant,shard)
    const current=()=>route(p)
    function write(expected,id,v,bytes,{restricted=false,kind='text'}={}) {
      return atomic(()=>{
        check(!frozen.has(p),'Writer frozen')
        const c=lease(p,expected)
        check(Number.isSafeInteger(id)&&id>0&&Number.isSafeInteger(v)&&v>0&&Buffer.isBuffer(bytes)&&
          bytes.length>0&&bytes.length<=4194304&&typeof restricted==='boolean'&&['scan','report','text'].includes(kind),'Invalid input')
        check(sql('SELECT coalesce(max(v),0) n FROM receipts WHERE p=? AND id=?').get(p,id).n===v-1,'Revision conflict')
        check(countPending(c,p)<maxPending,'Backlog limit')
        const row={p,id,v,sha:digest(bytes),size:bytes.length,restricted:+restricted,kind,available:clock()}
        row.ref=reference(row)
        record(c,row,bytes)
        sql('INSERT INTO receipts VALUES(?,?,?,?)').run(p,id,v,row.ref)
        return identity(row)
      })
    }
    function resolve(id,v) {
      const c=current().owner
      const r=sql('SELECT d.* FROM '+active(c)+'.docs d JOIN receipts USING(p,id,v,ref) WHERE p=? AND id=? AND v=?').get(p,id,v)
      check(r&&reference(r)===r.ref&&!r.restricted,'Unavailable revision')
      return {c,r}
    }
    return {current,write,metadata:(id,v)=>identity(resolve(id,v).r),
      read(id,v) {const {c,r}=resolve(id,v);return decode(keys[c],r)},
      pending:()=>countPending(current().owner,p),
      drain:(limit)=>atomic(()=>index(current().owner,p,limit)),
      rebuild() {
        return atomic(()=>{
          const c=current().owner
          active(c,true)
          sql('DELETE FROM a'+c+'.idx WHERE p=?').run(p)
          return index(c,p)
        })
      }}
  }
  function search(tenant,term) {
    check(tenants.includes(tenant)&&typeof term==='string'&&/^[a-z]{2,40}$/.test(term),'Invalid search')
    const unavailable=new Set(),hits=[]
    let pending=0,scans=0
    for(const shard of cells) {
      const p=part(tenant,shard),c=route(p).owner
      if(isolated.has(c)||secondary.has(c)){unavailable.add(c);continue}
      const from=`FROM a${c}.docs d JOIN receipts r USING(p,id,v,ref) LEFT JOIN a${c}.idx i USING(p,id,v)
        WHERE d.p=? AND d.restricted=0 AND d.v=(SELECT max(v) FROM receipts WHERE p=d.p AND id=d.id)`
      const coverage=sql("SELECT count(*) FILTER(WHERE d.kind='scan' AND i.body IS NULL) scans,count(*) FILTER(WHERE i.ready IS NULL AND d.kind!='scan') pending "+from).get(p)
      scans+=coverage.scans
      pending+=coverage.pending
      const rows=sql('SELECT d.p,d.id,d.v,d.sha,d.ref,d.size,d.kind,d.restricted '+from+' AND instr(i.body,?)>0 ORDER BY d.id LIMIT 25').all(p,term)
      for(const r of rows) {
        check(reference(r)===r.ref,'Invalid search receipt')
        hits.push({...identity(r),shard})
      }
    }
    return {hits:hits.sort((a,b)=>a.id-b.id||a.shard-b.shard).slice(0,25),
      partial:!!(unavailable.size||pending||scans),unavailable:[...unavailable],pending,scans}
  }
  function verify(p,c,zone) {
    const rows=sql('SELECT d.* FROM '+zone+c+'.docs d JOIN receipts USING(p,id,v,ref) WHERE p=? ORDER BY id,v').all(p)
    check(rows.length===sql('SELECT count(*) n FROM receipts WHERE p=?').get(p).n&&
      rows.length===sql('SELECT count(*) n FROM '+zone+c+'.docs WHERE p=?').get(p).n,'Receipt mismatch')
    for(const r of rows)decode(keys[c],r)
    return rows
  }
  function move(expected,to,whileCopying=()=>{},onFreeze=()=>{},{reverse=false}={}) {
    const {p}=expected
    check(!frozen.has(p),'Writer frozen')
    const from=lease(p,expected)
    check(from!==to,'Same cell')
    active(to,true)
    // Staged replicas never appear in search or direct reads. A failed attempt
    // can be retried by discarding just this inactive partition at the target.
    const baseline=reverse?sql('SELECT count(*) n FROM a'+to+'.docs WHERE p=?').get(p).n:atomic(()=>{
      const rows=verify(p,from,'a')
      for(const table of ['a'+to+'.docs','b'+to+'.docs','a'+to+'.idx'])sql('DELETE FROM '+table+' WHERE p=?').run(p)
      for(const r of rows)record(to,r,decode(keys[from],r))
      return rows.length
    })
    whileCopying()
    frozen.add(p)
    try {return atomic(()=>{
      lease(p,expected)
      active(to,true)
      onFreeze()
      active(from,true)
      active(to,true)
      const rows=verify(p,from,'a')
      verify(p,from,'b')
      for(const r of rows)if(!sql('SELECT 1 FROM a'+to+'.docs WHERE ref=?').get(r.ref))
        record(to,r,decode(keys[from],r))
      for(const z of ['a','b'])verify(p,to,z)
      if(reverse)sql('DELETE FROM a'+to+'.idx WHERE p=?').run(p)
      index(to,p)
      check(countPending(to,p)===0,'Incomplete index')
      check(sql('UPDATE routes SET owner=?,g=g+1 WHERE p=? AND owner=? AND g=?').run(to,p,from,expected.g).changes===1,'Writer fenced')
      return {from,to,baseline,replayed:rows.length-baseline,verified:rows.length,generation:expected.g+1}
    })} finally {frozen.delete(p)}
  }
  function recogniseScan(tenant,shard,id,v) {
    const scope=access(tenant,shard)
    const {owner,p}=scope.current()
    active(owner,true)
    const bytes=scope.read(id,v)
    const row=sql('SELECT kind FROM a'+owner+'.docs WHERE p=? AND id=? AND v=?').get(p,id,v)
    check(row.kind==='scan','Not a scan')
    const result=recognise(bytes.toString('base64'))
    check(result.fields[0].state==='Matched','Uncertain notice')
    const text=result.fields[0].value.toLowerCase()
    check(sql('UPDATE a'+owner+'.idx SET body=?,ready=? WHERE p=? AND id=? AND v=?').run(text,clock(),p,id,v).changes===1,'Missing scan')
    return text
  }
  function loseZone(c) {
    active(c,true)
    const start=performance.now()
    const owned=sql('SELECT p FROM routes WHERE owner=?').all(c)
    const verified=owned.reduce((n,{p})=>n+verify(p,c,'b').length,0)
    secondary.add(c)
    return {verified,ms:performance.now()-start}
  }
  function restore(c) {
    check(secondary.has(c),'No failed zone')
    for(const {p} of sql('SELECT p FROM routes WHERE owner=?').all(c))verify(p,c,'a')
    secondary.delete(c)
  }
  function inventory() {
    return cells.map(cell=>{
      const totals=sql(`SELECT count(*) revisions,count(*) FILTER(WHERE v=1) documents,
        coalesce(sum(size),0) bytes,count(*) FILTER(WHERE kind='report') pages
        FROM a${cell}.docs d JOIN routes t USING(p) WHERE t.owner=?`).get(cell)
      const resident=sql('SELECT sum(length(content)) bytes FROM a'+cell+'.docs').get().bytes??0
      return {cell,...totals,encryptedBothZones:resident*2}
    })
  }
  return {access,move,search,recogniseScan,loseZone,restore,inventory,close,batch:atomic,
    isolate(c,on=true){check(cells.includes(c),'Invalid cell');if(on)isolated.add(c);else isolated.delete(c)},
    damageMirror(c){active(c,true);sql('UPDATE b'+c+'.docs SET content=zeroblob(length(content))').run()}}
}
