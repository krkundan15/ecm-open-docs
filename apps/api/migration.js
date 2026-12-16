import { DatabaseSync } from 'node:sqlite'
import { generateKeyPairSync } from 'node:crypto'
import { ensure, fingerprint, mapped, metadata, reopen, signed, validate } from './migration-package.js'

// One operator-owned staging database per cohort. Source data is always read-only.
// Only a fully verified, independently reopened copy can serve destination reads.
export function migration({scope,source,path=':memory:'}) {
  const db = new DatabaseSync(path)
  const signer = generateKeyPairSync('ed25519')
  const receiver = generateKeyPairSync('ed25519')
  let active, quarantine, lastPreview, route='source'
  db.exec(`
    CREATE TABLE IF NOT EXISTS cohort (one INTEGER PRIMARY KEY, scope TEXT);
    CREATE TABLE IF NOT EXISTS staged (ref TEXT PRIMARY KEY, meta TEXT NOT NULL, data TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS baseline (ref TEXT PRIMARY KEY, policy TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS history (seq INTEGER PRIMARY KEY, event TEXT NOT NULL);
  `)
  db.prepare('INSERT OR IGNORE INTO cohort VALUES (1,?)').run(scope)
  if (db.prepare('SELECT scope FROM cohort WHERE one=1').get().scope!==scope) {
    db.close()
    throw Error('Wrong migration cohort.')
  }
  const list = db.prepare('SELECT * FROM staged ORDER BY ref')
  const write = db.prepare('INSERT OR REPLACE INTO staged VALUES (?,?,?)')
  const remove = db.prepare('DELETE FROM staged WHERE ref=?')
  const log = event=>db.prepare('INSERT INTO history(event) VALUES (?)').run(JSON.stringify(event))
  const history = ()=>db.prepare('SELECT event FROM history ORDER BY seq').all().map(x=>JSON.parse(x.event))
  const staged = ()=>list.all().map(r=>({...JSON.parse(r.meta),data:r.data}))
  function freeze() {
    const {scope:origin,records} = source()
    ensure(scope===origin,'Wrong source scope.')
    const totals = validate(records)
    const body = {format:'contentdesk/1',scope,entries:records.map(metadata)}
    return {records,totals,body,watermark:fingerprint(body)}
  }
  function plan(mapping) {
    const snapshot = freeze()
    const {records,totals,watermark} = snapshot
    const groups = [...new Set(records.flatMap(r=>r.groups))].sort()
    const unresolved = groups.filter(g=>!Object.hasOwn(mapping,g) ||
      typeof mapping[g]!=='string' || !/^[A-Za-z0-9_-]{1,64}$/.test(mapping[g]))
    const roles = groups.filter(g=>!unresolved.includes(g)).map(g=>mapping[g])
    if (new Set(roles).size!==roles.length) unresolved.push('Conflicting roles')
    const before = new Map(staged().map(item=>[item.ref,item]))
    const baseline = new Map(db.prepare('SELECT * FROM baseline').all().map(r=>[r.ref,JSON.parse(r.policy)]))
    const delta = [], access = []
    let reused=0
    if (!unresolved.length) {
      for (const record of records) {
        const prior = before.get(record.ref)
        const next = {...mapped(scope,record,mapping),data:record.data}
        before.delete(record.ref)
        if (prior && fingerprint(prior)===fingerprint(next)) { reused++; continue }
        const policy = prior ?? baseline.get(record.ref)
        if (policy && fingerprint([policy.groups,policy.rights])!==fingerprint([next.groups,next.rights]))
          access.push({ref:record.ref,from:policy.rights,to:next.rights,groups:[policy.groups,next.groups]})
        ensure(!prior?.held || next.held && prior.sha256===next.sha256,'Held record changed.')
        delta.push({action:prior?'update':'add',ref:record.ref,next})
      }
      for (const prior of before.values()) {
        ensure(!prior.held,'Held record cannot be removed.')
        delta.push({action:'remove',ref:prior.ref})
      }
    }
    const changes = delta.map(({action,ref})=>({action,ref}))
    const review = fingerprint([scope,watermark,mapping,changes,access])
    const preview = {...totals,watermark,groups,unresolved,reused,changes,access,review}
    return {snapshot,delta,preview}
  }
  function reverse() {
    route='source'
    active?.store.close()
    active=undefined
  }
  function block(error) {
    reverse()
    quarantine=error.message
    log({action:'quarantine',reason:quarantine})
    throw error
  }
  function preview(mapping) {
    try {
      const result = plan(mapping).preview
      lastPreview=result.review
      return result
    } catch (error) { return block(error) }
  }
  // Each committed record is its own checkpoint. A bounded call can yield to interactive work.
  function copy(mapping,{approval,limit=100}={}) {
    reverse()
    try {
      ensure(Number.isSafeInteger(limit) && limit>0 && limit<=1000,'Invalid batch size.')
      const {snapshot,delta,preview:p} = plan(mapping)
      ensure(!p.unresolved.length,'Resolve group mappings before copying.')
      ensure(!lastPreview || lastPreview===p.review,'Source or mapping changed. Repeat the preview and review.')
      lastPreview=undefined
      if (p.access.length) {
        ensure(approval===p.review,'Access changes require review.')
        log({action:'access-approved',review:approval,access:p.access})
      }
      const remember = db.prepare('INSERT OR IGNORE INTO baseline VALUES (?,?)')
      for (const record of snapshot.records) {
        const {groups,rights} = mapped(scope,record,mapping)
        remember.run(record.ref,JSON.stringify({groups,rights}))
      }
      const batch = delta.slice(0,limit)
      for (const {action,ref,next} of batch) {
        db.exec('BEGIN IMMEDIATE')
        try {
          if (next) write.run(ref,JSON.stringify(metadata(next)),next.data)
          else remove.run(ref)
          log({action,ref,watermark:p.watermark})
          db.exec('COMMIT')
        } catch (error) { db.exec('ROLLBACK'); throw error }
      }
      const remaining = delta.length-batch.length
      if (remaining) return {copied:batch.length,reused:p.reused,remaining}
      ensure(freeze().watermark===p.watermark,'Source changed during transfer.')
      const rows = staged()
      validate(rows)
      const bundle = {
        source:signed(snapshot.body,signer.privateKey),
        destination:signed({source:p.watermark,mapping,entries:rows.map(metadata),history:history()},receiver.privateKey),
        originals:rows.map(r=>({id:r.destinationId,data:r.data}))
      }
      const trust = {scope,watermark:p.watermark,mapping:structuredClone(mapping),
        sourceKey:signer.publicKey,destinationKey:receiver.publicKey}
      const store = reopen(bundle,trust)
      db.exec('DELETE FROM baseline')
      quarantine=undefined
      active={store,trust:{watermark:p.watermark,mapping:structuredClone(mapping)}}
      log({action:'reconciled',watermark:p.watermark})
      return {copied:batch.length,reused:p.reused,remaining,report:store.report,bundle,trust}
    } catch (error) { return block(error) }
  }
  function current() {
    try {
      const snap = freeze()
      ensure(active && snap.watermark===active.trust.watermark,'No current verified copy.')
      return snap
    } catch (error) { return block(error) }
  }
  function switchRoute(target) {
    ensure(['source','destination'].includes(target),'Invalid read route.')
    if (target==='destination') current()
    route=target
    log({action:'route',route})
  }
  function read(ref,group) {
    const snap = route==='source' ? freeze() : current()
    const byRef = new Map(snap.records.map(r=>[r.ref,r]))
    const item = byRef.get(ref)
    ensure(item?.groups.includes(group) && item.links.every(l=>byRef.get(l.ref).groups.includes(group)),'Record unavailable.')
    if (route==='source') return Buffer.from(item.data,'base64')
    try { return active.store.read(ref,active.trust.mapping[group]) }
    catch (error) { return block(error) }
  }
  return {preview,copy,switchRoute,read,history,status:()=>({route,quarantine,checkpoints:list.all().length}),
    close() { reverse(); db.close() }}
}
