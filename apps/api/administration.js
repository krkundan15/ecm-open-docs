import { randomBytes, timingSafeEqual } from 'node:crypto'
import { Problem, digest } from './documents.js'
import { operationsWorker } from './operations/worker.js'

// Local development budgets in milliseconds. Each tenant and operation has its own window.
export const budgets = Object.freeze({metadata:500, retrieval:5000, largeRead:10000,
  intake:5000, recognition:2000, annotation:500, renewal:500, mcp:500,
  monthlyOriginal:5000,monthlyMetadata:500,monthlyLarge:10000,cellCapacity:2000,readinessRead:5000,
  campaignA:5000,campaignB:5000,modelGovernance:2000})
export function operation(method,path) {
  if(method==='GET' && /^\/api\/CUST\d+\/documents\/[a-f0-9-]{36}\/\d+\/metadata$/.test(path))return 'monthlyMetadata'
  if(method==='GET' && /^\/api\/CUST\d+\/documents\/[a-f0-9-]{36}\/\d+$/.test(path))return 'monthlyOriginal'
  if(path==='/mcp')return 'mcp'
  if(path.startsWith('/api/renewal'))return 'renewal'
  if (path.startsWith('/api/evidence')) return method==='GET'?'retrieval':path.endsWith('/note')?'annotation':'recognition'
  if (!path.startsWith('/api/') || path.startsWith('/api/admin')) return
  if (method!=='GET' || path.includes('/uploads/')) return 'intake'
  return /\/documents\/[a-f0-9-]+\/\d+/.test(path)?'retrieval':'metadata'
}

export function integrations(mode,recognition) {
  const cloud=mode==='AWS'
  return [
    ['Browser workspace','Active','Loopback web interface'],
    ['Content API','Active','Customer-scoped revisions and verified downloads'],
    ['SQLite catalogue',cloud?'Inactive':'Active','Local storage and revision history'],
    ['Amazon S3',cloud?'Selected':'Inactive','Private object versions'],
    ['Amazon DynamoDB',cloud?'Selected':'Inactive','AWS revision catalogue'],
    ['AWS CLI profile',cloud?'Selected':'Inactive','SDK authentication'],
    ['Resumable intake',cloud?'Unavailable':'Active','Chunked upload and integrity checks'],
    ['Audit and outbox','Active','Revision receipts and change events'],
    ['Synthetic inspection','Active','Local file checks during intake'],
    ['Native OCR / ICR',recognition?'Active':'Disabled','Fixed forms and synthetic scan review'],
    ['Scan models',cloud?'Unavailable':recognition?'On demand':'Disabled','Local PP-OCRv6, Tesseract, MNIST and TrOCR. Requires the optional OCR setup.'],
    ['Evidence review',cloud?'Unavailable':'Active','Originals, citations and reviewer decisions'],
    ['Agreements and reports','Isolated','Phase 2 SQLite workflows'],
    ['Native ETL','Isolated','Phase 3 reversible transfers and signed packages'],
    ['Content identity','Isolated','Offline signed filing and media examples'],
    ['AWS lifecycle','Isolated','Inventory, temporary test cycles and teardown'],
    ['Backup and recovery','Isolated','Protected snapshot exercises'],
    ['Operator registry','Isolated','Synthetic operator contracts'],
    ['Administration','Active','Local authentication and performance review'],
    ['Operations rehearsal','Isolated','Background worker with disposable encrypted stores'],
    ['Cell capacity','Isolated','Four local cells, partition routing, search and simulated zone recovery'],
    ['Replacement readiness','Isolated','Paired local controls and reversible authority switch'],
    ['Scale campaigns','Isolated','Physical samples, signed inventories and routing projections'],
    ['Native notice verification','Isolated','Synthetic issuer and filing signatures for human review'],
    ['Private model controls',cloud?'Unavailable':'Isolated','Synthetic permissions, withdrawal and paired evaluation. Training disabled.'],
    ['Working repository baseline','Unavailable','Matched incumbent measurements required'],
    ['Statement archive baseline','Unavailable','Matched incumbent measurements required'],
    ['Monthly measurements','Active','Verified originals and exact revision metadata'],
    ['Renewal workflow',cloud?'Inactive':'Active','Typed facts and human review'],
    ['MCP',cloud?'Inactive':'Restricted','Admin-granted, read-only renewal tools'],
    ['Model inference',cloud?'Inactive':'Active','Local intent classifier with bounded input']
  ].map(([name,state,purpose])=>({name,state,purpose}))
}

const secret=()=>randomBytes(24).toString('base64url')
const denied=()=>new Problem(401,'Administrator login required.')
export function administration(db,{tenant,mode,clock=Date.now,elapsed=()=>performance.now(),enabled=()=>false}) {
  const code=secret()
  const sessions=new Map()
  const grants=new Map()
  let incomplete=false
  let running=false
  db.exec(`
    CREATE TABLE IF NOT EXISTS monthly_latency (
      tenant TEXT, period TEXT, kind TEXT, ms INTEGER, ok INTEGER, n INTEGER,
      PRIMARY KEY(tenant,period,kind,ms,ok)
    );
    CREATE TABLE IF NOT EXISTS measurements (
      seq INTEGER PRIMARY KEY, tenant TEXT, kind TEXT, ms REAL, ok INTEGER, at INTEGER
    );
    CREATE INDEX IF NOT EXISTS metric_window ON measurements(tenant,kind,seq);
    CREATE TABLE IF NOT EXISTS decisions (
      tenant TEXT, snapshot TEXT, kind TEXT, actor TEXT, reason TEXT, decision TEXT, at INTEGER, evidence TEXT,
      PRIMARY KEY(tenant,snapshot)
    );
  `)
  const insert=db.prepare('INSERT INTO measurements(tenant,kind,ms,ok,at) VALUES(?,?,?,?,?)')
  const period=()=>new Date(clock()).toISOString().slice(0,7)
  const tally=db.prepare(`INSERT INTO monthly_latency VALUES(?,?,?,?,?,1)
    ON CONFLICT(tenant,period,kind,ms,ok) DO UPDATE SET n=n+1`)
  const trim=db.prepare(`DELETE FROM measurements WHERE tenant=? AND kind=? AND seq <
    (SELECT seq FROM measurements WHERE tenant=? AND kind=? ORDER BY seq DESC LIMIT 1 OFFSET 99)`)
  function record(kind,ms,ok) {
    if (!Object.hasOwn(budgets,kind) || !Number.isFinite(ms) || ms<0) throw Error('Invalid measurement.')
    if(kind.startsWith('monthly'))return tally.run(tenant,period(),kind,Math.ceil(ms),Number(ok))
    insert.run(tenant,kind,ms,Number(ok),clock())
    trim.run(tenant,kind,tenant,kind)
  }
  function timer(method,path,response) {
    const kind=operation(method,path)
    if (!kind) return
    const start=elapsed()
    if(kind.startsWith('monthly') && response) {
      let status=500,size=0,ready,done=false
      const complete=sent=>{
        if(done)return
        done=true
        if(status>=400&&status<500&&status!==408&&status!==429)return
        try {
          const name=kind==='monthlyOriginal'&&size>2000000?'monthlyLarge':kind
          const ms=ready??elapsed()-start
          const ok=sent&&status===200&&ready!==undefined
          record(name,ms,ok)
          record(name==='monthlyMetadata'?'metadata':name==='monthlyLarge'?'largeRead':'retrieval',ms,ok)
        } catch {incomplete=true}
      }
      response.once('finish',()=>complete(true))
      response.once('close',()=>complete(false))
      return (code,bytes)=>{status=code;size=bytes;ready=elapsed()-start;if(response.destroyed)complete(false)}
    }
    return (status,size)=>{
      if (status>=400 && status<500 && status!==408 && status!==429) return
      // A monitoring failure must not turn an already committed document into a failed write.
      try { record(kind==='retrieval' && size>2000000?'largeRead':kind,elapsed()-start,status<400) }
      catch { incomplete=true }
    }
  }
  function metric(kind) {
    if(kind.startsWith('monthly')) {
      const month=period()
      const bins=db.prepare('SELECT ms,ok,n FROM monthly_latency WHERE tenant=? AND period=? AND kind=? ORDER BY ms,ok').all(tenant,month,kind)
      const count=bins.reduce((sum,r)=>sum+r.n,0)
      const limit=budgets[kind]
      if(!count)return {month,kind,count,limit,state:'Untested'}
      const failures=bins.reduce((sum,r)=>sum+(r.ok?0:r.n),0)
      let rank=Math.ceil(count*.99)
      const p99=bins.find(r=>(rank-=r.n)<=0).ms
      const snapshot=digest(JSON.stringify([tenant,month,kind,limit,bins]))
      const breach=p99>limit||failures/count>.0005
      const prior=db.prepare('SELECT decision FROM decisions WHERE tenant=? AND snapshot=?').get(tenant,snapshot)
      return {month,kind,count,limit,failures,p99,snapshot,breach,state:breach?(prior?.decision??'Pending'):'Within target'}
    }
    const samples=db.prepare('SELECT seq,ms,ok FROM measurements WHERE tenant=? AND kind=? ORDER BY seq DESC LIMIT 100').all(tenant,kind)
    const count=samples.length
    const limit=budgets[kind]
    if (!count) return {kind,count,limit,state:'Untested'}
    const values=samples.map(r=>r.ms).sort((a,b)=>a-b)
    const p99=values[Math.ceil(0.99*count)-1]
    const failures=samples.filter(r=>!r.ok).length
    const snapshot=digest(JSON.stringify([tenant,kind,limit,samples]))
    const breach=p99>limit || failures/count>0.0005
    const previous=db.prepare('SELECT decision FROM decisions WHERE tenant=? AND snapshot=?').get(tenant,snapshot)
    return {kind,count,failures,p99,limit,snapshot,breach,state:breach?(previous?.decision??'Pending'):'Within target'}
  }
  function login(value) {
    if (typeof value!=='string' || Buffer.byteLength(value)!==code.length ||
        !timingSafeEqual(Buffer.from(value),Buffer.from(code))) throw denied()
    const token=secret()
    const expires=clock()+900000
    for (const [id,end] of sessions) if (end<=clock()) sessions.delete(id)
    sessions.set(token,expires)
    return {token,expires}
  }
  function access(header,action,input={}) {
    const token=/^Bearer ([a-zA-Z0-9_-]{32})$/.exec(header)?.[1]
    if (!(sessions.get(token)>clock())) { sessions.delete(token); throw denied() }
    if (action==='logout') { sessions.delete(token); grants.delete(token); return {signedOut:true} }
    if (action==='delegate' && mode==='Local') {
      const key=secret()
      grants.set(token,key)
      return {key}
    }
    if (action==='revoke') {grants.delete(token);return {revoked:true}}
    if (action==='decision') {
      const {kind,snapshot,decision,reason}=input??{}
      if (typeof kind!=='string' || !Object.hasOwn(budgets,kind) ||
          !['Approved exception','Rejected'].includes(decision) ||
          typeof reason!=='string' || reason.trim().length<5 || reason.length>300)
        throw new Problem(400,'Choose a decision and provide a reason of 5 to 300 characters.')
      const current=metric(kind)
      if (incomplete || current.state!=='Pending' || current.snapshot!==snapshot)
        throw new Problem(409,'Measurement changed or already reviewed. Refresh before deciding.')
      db.prepare('INSERT INTO decisions VALUES (?,?,?,?,?,?,?,?)').run(tenant,snapshot,kind,
        'local-admin',reason.trim(),decision,clock(),JSON.stringify(current))
    } else if (action!=='overview') throw new Problem(404,'Unknown operation.')
    const metrics=Object.keys(budgets).map(metric)
    const history=db.prepare('SELECT kind,actor,reason,decision,at,evidence FROM decisions WHERE tenant=? ORDER BY rowid DESC LIMIT 30').all(tenant)
    return {integrations:integrations(mode,enabled()),metrics,history,incomplete,
      blocked:incomplete || metrics.some(m=>m.state==='Pending'||m.state==='Rejected')}
  }
  function client(header) {
    for(const [session,key] of grants) {
      if(!(sessions.get(session)>clock())) grants.delete(session)
      else if(header==='Bearer '+key)return
    }
    throw new Problem(401,'Read-only MCP delegation required.')
  }
  async function rehearse(header,task='rehearse') {
    access(header,'overview')
    if(running)throw new Problem(409,'A rehearsal is already running.')
    running=true
    const learning=['dataset','withdrawal','evaluation'].includes(task)
    const start=elapsed()
    try {
      if(learning && mode!=='Local')throw new Problem(404,'Local exercise only.')
      const report=await operationsWorker(task)
      access(header,'overview')
      if(learning)record('modelGovernance',elapsed()-start,true)
      if(task==='capacity')record('cellCapacity',Math.max(...report.cohorts.map(c=>c.searchP95)),report.withinTargets)
      if(task==='readiness')record('readinessRead',Math.max(...report.rows.flatMap(r=>[r.control.readP99,r.trial.readP99])),true)
      if(task==='campaignA'||task==='campaignB')record(task,Math.max(...report.cohorts.map(c=>c.p99ms)),report.withinLocalTargets)
      return report
    } catch(error) {
      if(learning && mode==='Local' && !(error instanceof Problem))record('modelGovernance',elapsed()-start,false)
      throw error
    } finally {running=false}
  }
  return {code,login,access,timer,record,client,rehearse}
}
