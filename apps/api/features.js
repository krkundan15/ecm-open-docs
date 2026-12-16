import { DatabaseSync } from 'node:sqlite'
import { administration } from './administration.js'
import { evidenceService, seedForms } from './evidence.js'
import { renewals } from './renewals.js'
import { scans } from './scans.js'

export async function features(repo,{path=':memory:',tenant='demo',mode='Local',recognition=true,clock,elapsed}={}) {
  const db=new DatabaseSync(path)
  try {
    const evidence=mode==='Local'?evidenceService(db,{enabled:recognition}):undefined
    if(evidence) await seedForms(repo)
    const renewal=mode==='Local'?renewals(db):undefined
    const scan=evidence?scans(db,{enabled:recognition}):undefined
    renewal?.seed(repo)
    const admin=administration(db,{tenant,mode,clock,elapsed,enabled:()=>!!evidence?.enabled})
    return {admin,evidence,renewal,scan,close:()=>{scan?.close(); db.close()}}
  } catch(error) { db.close(); throw error }
}
