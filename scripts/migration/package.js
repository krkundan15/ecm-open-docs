import { createPublicKey, randomUUID } from 'node:crypto'
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs'
import { join } from 'node:path'
import { reopen } from '../../apps/api/migration-package.js'

export function savePackage({bundle,trust}) {
  const id=randomUUID()
  const folder=join('.local','phase3',id)
  mkdirSync(folder,{recursive:true})
  const write=(name,value)=>writeFileSync(join(folder,name),JSON.stringify(value,null,2)+'\n',{flag:'wx',mode:0o600})
  write('package.json',bundle)
  const publicKey=key=>key.export({type:'spki',format:'pem'})
  write('trust.json',{...trust,sourceKey:publicKey(trust.sourceKey),destinationKey:publicKey(trust.destinationKey)})
  return id
}

export function verifySaved(id) {
  if (!/^[0-9a-f-]{36}$/.test(id)) throw Error('Supply the local export ID.')
  const read=name=>JSON.parse(readFileSync(join('.local','phase3',id,name),'utf8'))
  const trust=read('trust.json')
  const db=reopen(read('package.json'),{...trust,sourceKey:createPublicKey(trust.sourceKey),
    destinationKey:createPublicKey(trust.destinationKey)})
  try { return db.report } finally { db.close() }
}
if (import.meta.main) console.log(JSON.stringify(verifySaved(process.argv[2]),null,2))
