import { DatabaseSync } from 'node:sqlite'
import { sign, verify } from 'node:crypto'
import { digest, maxBytes } from './documents.js'

const encode = value => Buffer.from(JSON.stringify(value))
export const fingerprint = value => digest(encode(value))
export const metadata = ({data,...item}) => item
const same = (a,b) => fingerprint(a)===fingerprint(b)
export function ensure(ok,message='Package integrity check failed.') {
  if (!ok) throw Error(message)
}
export function signed(body,key) {
  return {body,signature:sign(null,encode(body),key).toString('base64')}
}

export function validate(records) {
  ensure(Array.isArray(records) && records.length>0,'Empty inventory.')
  const byRef = new Map()
  const members = new Map()
  for (const r of records) {
    ensure(!byRef.has(r.ref),'Duplicate reference.')
    ensure(typeof r.ref==='string' && /^(?:files|shares|agreements|statements)\/[a-zA-Z0-9_-]+(?:\/[a-zA-Z0-9_-]+)+$/.test(r.ref) &&
      r.ref.startsWith(r.kind+'/') && Number.isSafeInteger(r.version) && r.version>0 &&
      typeof r.receiptId==='string' && r.receiptId.length && typeof r.held==='boolean' &&
      ['standard','extended'].includes(r.retention) && Array.isArray(r.links) && Array.isArray(r.groups))
    ensure(typeof r.data==='string' && r.data.length<=4*Math.ceil(maxBytes/3))
    const bytes = Buffer.from(r.data,'base64')
    ensure(bytes.length>0 && r.size===bytes.length && bytes.toString('base64')===r.data && digest(bytes)===r.sha256,
      'Original length or SHA-256 mismatch.')
    byRef.set(r.ref,r)
    if (r.kind==='statements') {
      const id = r.ref.slice(0,r.ref.lastIndexOf('/'))
      if (!members.has(id)) members.set(id,[])
      members.get(id).push(r)
    }
  }
  for (const r of records) for (const link of r.links) {
    const target = byRef.get(link.ref)
    ensure(target?.kind==='files' && target.receiptId===link.receiptId && target.sha256===link.sha256,'Broken revision link.')
  }
  for (const pages of members.values()) {
    pages.sort((a,b)=>a.meta.page-b.meta.page)
    const first = pages[0]
    ensure(pages.every(({meta,held,receiptId},i)=>meta.page===i+1 && meta.pages===pages.length &&
      meta.account===first.meta.account && meta.memberHash===first.meta.memberHash &&
      same(meta.resources,first.meta.resources) && held===first.held && receiptId===first.receiptId) &&
      digest(pages.map(r=>Buffer.from(r.data,'base64').toString()).join('\f'))===first.meta.memberHash,
      'Statement pages do not reconcile.')
  }
  return {records:records.length,bytes:records.reduce((n,r)=>n+r.size,0),
    links:records.reduce((n,r)=>n+r.links.length,0),heldRecords:records.filter(r=>r.held).length,
    members:members.size,pages:records.filter(r=>r.kind==='statements').length}
}

export function mapped(scope,record,mapping) {
  const rights = record.groups.map(g=>Object.hasOwn(mapping,g) && mapping[g])
  ensure(rights.every(r=>typeof r==='string' && /^[A-Za-z0-9_-]{1,64}$/.test(r)),'Unresolved access mapping.')
  return {...metadata(record),destinationId:fingerprint([scope,record.ref]),rights:rights.sort()}
}

// The trusted keys, scope, expected source digest and approved mapping travel separately.
// The package never gets to assert its own signing identity or choose a target path.
export function reopen(bundle,trust,path=':memory:') {
  const {source,destination,originals} = bundle
  for (const [part,key] of [[source,trust.sourceKey],[destination,trust.destinationKey]]) {
    const signature = Buffer.from(part.signature,'base64')
    ensure(key?.asymmetricKeyType==='ed25519' && signature.toString('base64')===part.signature &&
      verify(null,encode(part.body),key,signature),
      'Invalid manifest signature.')
  }
  const {scope,entries,format} = source.body
  ensure(format==='contentdesk/1' && scope===trust.scope && fingerprint(source.body)===trust.watermark &&
    destination.body.source===trust.watermark && same(destination.body.mapping,trust.mapping),'Unexpected scope, mapping or watermark.')
  const expected = entries.map(entry=>mapped(scope,entry,trust.mapping))
  ensure(same(expected,destination.body.entries),'Destination manifest differs from the source.')
  ensure(Array.isArray(originals) && originals.length===expected.length,'Original count mismatch.')
  const db = new DatabaseSync(path)
  try {
    db.exec('BEGIN IMMEDIATE')
    ensure(!db.prepare("SELECT 1 FROM sqlite_master WHERE type='table'").get(),'Destination must be empty.')
    db.exec('CREATE TABLE imported (id TEXT PRIMARY KEY, metadata TEXT NOT NULL, bytes BLOB NOT NULL)')
    const insert = db.prepare('INSERT INTO imported VALUES (?,?,?)')
    for (const [i,item] of expected.entries()) {
      const original = originals[i]
      ensure(item.destinationId===original.id && typeof original.data==='string' &&
        original.data.length<=4*Math.ceil(maxBytes/3),'Unexpected original.')
      const bytes = Buffer.from(original.data,'base64')
      ensure(bytes.toString('base64')===original.data)
      insert.run(original.id,JSON.stringify(item),bytes)
    }
    const get = db.prepare('SELECT * FROM imported WHERE id=?')
    const inventory = expected.map(item=>{
      const row = get.get(item.destinationId)
      ensure(row && same(JSON.parse(row.metadata),item))
      return {...item,data:Buffer.from(row.bytes).toString('base64')}
    })
    const totals = validate(inventory)
    db.exec('CREATE TABLE manifests (source TEXT, destination TEXT)')
    db.prepare('INSERT INTO manifests VALUES (?,?)').run(JSON.stringify(source),JSON.stringify(destination))
    db.exec('COMMIT')
    db.exec('PRAGMA query_only=ON')
    const refs = new Map(expected.map(item=>[item.ref,item]))
    return {
      report:{...totals,differences:0,watermark:trust.watermark},
      read(ref,role) {
        const item = refs.get(ref)
        ensure(item?.rights.includes(role) && item.links.every(l=>refs.get(l.ref).rights.includes(role)),'Record unavailable.')
        const row = get.get(item.destinationId)
        ensure(row && same(JSON.parse(row.metadata),item) && row.bytes.length===item.size && digest(row.bytes)===item.sha256)
        return Buffer.from(row.bytes)
      },
      close:()=>db.close()
    }
  } catch (error) { db.close(); throw error }
}
