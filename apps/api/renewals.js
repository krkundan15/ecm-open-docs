import { generateKeyPairSync, sign, verify, randomUUID } from 'node:crypto'
import { digest, Problem } from './documents.js'
import { intent } from './renewal-intent.js'

const customer='CUST1001'
const serial=value=>JSON.stringify(value)
const hash=value=>digest(serial(value))
const unavailable=()=>new Problem(404,'Agreement unavailable.')
const conflict=()=>new Problem(409,'Agreement changed. Reopen the current evidence.')
const invalid=()=>new Problem(422,'Evidence cannot support publication.')
const valid=id=>typeof id==='string' && /^AGR-[0-9]{1,8}$/.test(id)
export const passage='Clause 7.2 · Give at least 60 calendar days of written notice before renewal.'
export function syntheticAgreement(id='AGR-204',version=3,clause=passage) {
  return {id,version,pages:['Renewal agreement · '+id,'Parties and definitions','Services and fees',
    ['7.1 · The term renews annually.',clause,'7.3 · Deliver notices to the registered office.',
      'Margin initials · unclear. Verify manually.'].join('\n')]}
}

// Closed synthetic schema. Unknown language, extra clauses and conflicting passages fail closed.
function derive(scope,source) {
  const {id,version,pages}=source
  const line=pages[3]?.split('\n')[1]??''
  const match=/^Clause 7\.2 · Give at least ([1-9]\d{0,2}) calendar days of written notice before renewal\.$/.exec(line)
  const supported=!!match && serial(source)===serial(syntheticAgreement(id,version,line))
  const start=pages[3].indexOf(line)
  const citation={id,version,page:4,clause:'7.2',sha256:hash(source),span:[start,start+line.length]}
  const evidenceId=hash([scope,citation])
  const fact=supported?{minimum:Number(match[1]),unit:'calendar days',condition:'before renewal',method:'in writing'}:null
  return {id,version,citation,evidenceId,fact,answer:fact?
    'At least '+fact.minimum+' calendar days before renewal, in writing.':'No verified answer. Review the original.'}
}

export function renewals(db,options={}) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS renewal_documents(
      scope TEXT, id TEXT, version INTEGER, source TEXT, seal TEXT, decision TEXT,
      PRIMARY KEY(scope,id,version));
    CREATE TABLE IF NOT EXISTS renewal_events(
      seq INTEGER PRIMARY KEY, scope TEXT, id TEXT, event TEXT);
    CREATE TABLE IF NOT EXISTS renewal_outbox(
      evidence TEXT PRIMARY KEY, scope TEXT, fact TEXT);
  `)
  const insert=db.prepare('INSERT INTO renewal_documents VALUES(?,?,?,?,?,?)')
  const latest=db.prepare('SELECT * FROM renewal_documents WHERE scope=? AND id=? ORDER BY version DESC LIMIT 1')
  const exact=db.prepare('SELECT * FROM renewal_documents WHERE scope=? AND id=? AND version=?')
  const log=db.prepare('INSERT INTO renewal_events(scope,id,event) VALUES(?,?,?)')
  const emit=(scope,id,event)=>log.run(scope,id,serial({...event,at:new Date().toISOString()}))
  const tickets=new Map()
  const sources=db.prepare('SELECT * FROM renewal_documents WHERE scope=? ORDER BY id,version')
  function atomic(work) {
    db.exec('BEGIN IMMEDIATE')
    try { const value=work();db.exec('COMMIT');return value }
    catch(e){db.exec('ROLLBACK');throw e}
  }
  function inspect(row) {
    if(!row)throw unavailable()
    const source=JSON.parse(row.source)
    const review=JSON.parse(row.decision)
    if(row.id!==source.id||row.version!==source.version||row.seal!==hash([row.scope,source,review]))throw invalid()
    const data=derive(row.scope,source)
    return {data:{...data,review,revision:hash([data.evidenceId,review])},source}
  }
  function ingest(scope,source) {
    const {id,version,pages}=source
    if(!valid(id)||!Number.isSafeInteger(version)||version<1||!Array.isArray(pages)||pages.length!==4||
       !pages.every(s=>typeof s==='string'&&s.length>0&&s.length<=4096))throw invalid()
    const prior=latest.get(scope,id)
    if(prior && version!==prior.version+1)throw conflict()
    const decision={state:'Proposed'}
    insert.run(scope,id,version,serial(source),hash([scope,source,decision]),serial(decision))
  }
  function bind(repo) {
    function context(id,version,action='read') {
      if(!valid(id))throw unavailable()
      return repo.evidenceContext(customer,id,version,action)
    }
    function resolve(id,version) {
      const {scope}=context(id,version)
      const result=inspect(version===undefined?latest.get(scope,id):exact.get(scope,id,version))
      context(id,result.data.version)
      return result
    }
    function read(id,version) {return resolve(id,version).data}
    function ask(id,question) {
      const data=read(id)
      const {scope,actor}=context(id,data.version)
      const result=intent(question,options)
      emit(scope,id,{actor,action:'question',evidenceId:data.evidenceId,...result})
      if(!result.accepted||!data.fact)
        return {id,version:data.version,citation:data.citation,evidenceId:data.evidenceId,
          manual:true,reason:result.accepted?'Unsupported source':result.reason}
      return data
    }
    function cite(id,version,evidenceId) {
      const {data,source}=resolve(id,version)
      if(data.evidenceId!==evidenceId)throw unavailable()
      return {...data,pageText:source.pages[3]}
    }
    function open(id,version,evidenceId) {
      const data=cite(id,version,evidenceId)
      if(read(id).revision!==data.revision)throw conflict()
      const {actor,scope}=context(id,version)
      const ticket=randomUUID()
      for(const [k,v] of tickets)if(v.until<Date.now())tickets.delete(k)
      tickets.set(ticket,{scope,actor,revision:data.revision,until:Date.now()+300000})
      return {...data,ticket}
    }
    function decide(action,input) {
      if(!['confirm','publish'].includes(action))throw invalid()
      const {id,ticket,revision,reason,initials}=input??{}
      const permit=tickets.get(ticket)
      return atomic(()=>{
        const data=read(id)
        const {scope,actor}=context(id,data.version,action)
        if(!permit||permit.actor!==actor||permit.scope!==scope||permit.until<=Date.now()||
           permit.revision!==revision||revision!==data.revision)throw conflict()
        if(!data.fact || !Object.keys(input).every(k=>['id','ticket','revision','reason','initials'].includes(k)))throw invalid()
        const confirming=action==='confirm'
        if(data.review.state!==(confirming?'Proposed':'Confirmed'))throw conflict()
        if(confirming && (initials!==true || typeof reason!=='string'||reason.trim().length<5||reason.length>240))throw invalid()
        const review=confirming?{state:'Confirmed',by:actor,reason:reason.trim(),initialsReviewed:true}:
          {...data.review,state:'Published',publishedBy:actor}
        const source=resolve(id,data.version).source
        db.prepare('UPDATE renewal_documents SET decision=?,seal=? WHERE scope=? AND id=? AND version=?')
          .run(serial(review),hash([scope,source,review]),scope,id,data.version)
        const next=read(id)
        if(!confirming)db.prepare('INSERT INTO renewal_outbox VALUES(?,?,?)').run(data.evidenceId,scope,serial(next))
        emit(scope,id,{actor,action,evidenceId:data.evidenceId,review})
        context(id,data.version,action)
        tickets.delete(ticket)
        return next
      })
    }
    return {read,ask,cite,open,decide}
  }
  // Trusted provisioning, never exposed through a browser route.
  function pack(scope) {
    const rows=sources.all(scope)
    rows.forEach(inspect)
    const events=db.prepare('SELECT scope,id,event FROM renewal_events WHERE scope=? ORDER BY seq').all(scope)
    const body=serial({scope,rows,events})
    const {publicKey,privateKey}=generateKeyPairSync('ed25519')
    return {body,signature:sign(null,Buffer.from(body),privateKey),publicKey}
  }
  function restore(scope,{body,signature},trustedKey) {
    if(trustedKey?.asymmetricKeyType!=='ed25519'||!verify(null,Buffer.from(body),trustedKey,signature))throw invalid()
    const snapshot=JSON.parse(body)
    if(snapshot.scope!==scope)throw unavailable()
    atomic(()=>{
      if(sources.get(scope))throw conflict()
      for(const row of snapshot.rows) {
        if(row.scope!==scope)throw unavailable()
        inspect(row)
        insert.run(scope,row.id,row.version,row.source,row.seal,row.decision)
      }
      for(const event of snapshot.events) {
        if(event.scope!==scope)throw unavailable()
        log.run(scope,event.id,event.event)
      }
    })
  }
  function seed(repo) {
    const {scope}=repo.evidenceContext(customer,'AGR-204',3,'read')
    if(!latest.get(scope,'AGR-204'))ingest(scope,syntheticAgreement())
  }
  return {bind,ingest,pack,restore,seed}
}
