import { DatabaseSync } from 'node:sqlite'
import { createCipheriv, createDecipheriv, randomBytes } from 'node:crypto'
import { digest } from '../documents.js'

export function check(condition,message) {
  if(!condition) throw Error(message)
}
export function transaction(db,work) {
  db.exec('BEGIN IMMEDIATE')
  try { const result=work();db.exec('COMMIT');return result }
  catch(error){db.exec('ROLLBACK');throw error}
}
export const keyRef=(tenant,id,version)=>JSON.stringify([tenant,id,version])
export function seal(key,epoch,tenant,id,version,bytes) {
  const iv=randomBytes(12)
  const cipher=createCipheriv('aes-256-gcm',key,iv)
  cipher.setAAD(Buffer.from(keyRef(tenant,id,version)))
  const content=Buffer.concat([iv,cipher.update(bytes),cipher.final(),cipher.getAuthTag()])
  return {tenant,id,version,epoch,sha:digest(bytes),size:bytes.length,content}
}
export function unseal(key,row) {
  check(key && row,'Unavailable key or object')
  const {tenant,id,version,content}=row
  const cipher=createDecipheriv('aes-256-gcm',key,content.subarray(0,12))
  cipher.setAAD(Buffer.from(keyRef(tenant,id,version)))
  cipher.setAuthTag(content.subarray(-16))
  const bytes=Buffer.concat([cipher.update(content.subarray(12,-16)),cipher.final()])
  check(bytes.length===row.size && digest(bytes)===row.sha,'Integrity failure')
  return bytes
}
export function objects(path,readOnly=false) {
  const db=new DatabaseSync(path,{readOnly})
  if(!readOnly)db.exec(`PRAGMA synchronous=FULL;
    CREATE TABLE IF NOT EXISTS objects (
      tenant TEXT, id INTEGER, version INTEGER, epoch INTEGER, sha TEXT, size INTEGER, content BLOB,
      PRIMARY KEY(tenant,id,version)
    ) WITHOUT ROWID;`)
  const get=db.prepare('SELECT * FROM objects WHERE tenant=? AND id=? AND version=?')
  const meta=db.prepare('SELECT sha,size,epoch FROM objects WHERE tenant=? AND id=? AND version=?')
  const insert=db.prepare('INSERT INTO objects VALUES(?,?,?,?,?,?,?)')
  const change=db.prepare('UPDATE objects SET epoch=?,content=? WHERE tenant=? AND id=? AND version=? AND sha=?')
  const remove=db.prepare('DELETE FROM objects WHERE tenant=? AND id=? AND version=?')
  const count=db.prepare('SELECT count(*) AS n FROM objects')
  return {db,close:()=>db.close(),count:()=>count.get().n,
    get:(...args)=>get.get(...args),metadata:(...args)=>meta.get(...args),
    put:r=>insert.run(r.tenant,r.id,r.version,r.epoch,r.sha,r.size,r.content),
    remove:(...args)=>remove.run(...args),
    replace:r=>check(change.run(r.epoch,r.content,r.tenant,r.id,r.version,r.sha).changes===1,'Rotation conflict')}
}
