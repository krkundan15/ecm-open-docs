import { randomUUID } from 'node:crypto'
import { DatabaseSync } from 'node:sqlite'
import { existsSync, readFileSync, unlinkSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { digest, repository } from '../apps/api/documents.js'
import { sqlite } from '../apps/api/sqlite.js'
import { migration } from '../apps/api/migration.js'
import { inventory } from '../apps/api/migration-source.js'
import { customer, agreementId, agreement, ref, batch } from './phase2-fixtures.js'

export const mapping = {Operations:'Officers',Legal:'Counsel',Accounts:'Statements'}
export const contract = 'agreements/AGR-204/3'
export const statement = 'statements/BANK/2026-11/1/S-018/2'
export const scope = 'synthetic#'+customer
const temporary = ()=>join(tmpdir(),'contentdesk-transfer-'+randomUUID()+'.sqlite')
export function share(id,text) {
  return {id,scope,version:1,receiptId:randomUUID(),filename:'record.txt',bytes:Buffer.from(text)}
}

export async function fixture() {
  const path=temporary(), stage=temporary()
  const store=sqlite(path,{phase2:true})
  const repo=repository(store,'synthetic',[customer])
  const w=repo.workflows
  const shares=[share('001','Synthetic meeting note'),share('002','Obsolete checklist')]
  const options={tenant:'synthetic',customer,shares,groupsFor:({ref})=>
    ref.includes('/S-019/') ? ['Accounts'] : ['Operations','Legal']}
  const source=()=>inventory(path,options)
  let job
  function restart() {
    job?.close()
    job=migration({scope,source,path:stage})
    return job
  }
  function close() {
    job?.close()
    for (const file of [path,stage]) if (existsSync(file)) unlinkSync(file)
  }
  try {
    let page,annex
    try {
      const id=randomUUID()
      for (const base of [0,1]) {
        const r=await repo.save(customer,{id,base,filename:'terms.txt',title:'Annex',category:'Legal'},
          Buffer.from('Synthetic conditions '+(base+1)))
        if (!base) annex=r
      }
      store.maintenance.preserve(scope,id,{retention:'extended',held:true},'custodian')
      for (let base=0;base<3;base++) {
        const edit=await w.edit(customer,agreementId,w.checkout(customer,agreementId,base),{
          ...agreement,body:base===2?agreement.body:'Earlier terms '+(base+1),parts:[{id,version:1}]
        })
        await w.release(customer,agreementId,edit)
      }
      await w.edit(customer,agreementId,w.checkout(customer,agreementId,3),{...agreement,body:'Private amendment'})
      await w.sealReport(customer,batch())
      w.holdStatement(customer,ref,true)
      page=w.reprint(customer,ref,2).bytes
      const other=repository(store,'other',[customer])
      await other.save(customer,{id,base:0,filename:'private.txt',title:'Other tenant',category:'Legal'},Buffer.from('Excluded tenant'))
    } finally { store.close() }
    restart()
    const hash=()=>digest(readFileSync(path))
    const originalHash=hash()
    function restrict() {
      const prior=options.groupsFor
      options.groupsFor=r=>r.ref===contract ? ['Legal'] : prior(r)
    }
    // Inject a real failed write after the agreements partition has committed.
    function interrupt(enabled) {
      const db=new DatabaseSync(stage)
      try {
        db.exec(enabled ? `CREATE TRIGGER stop_partition BEFORE INSERT ON staged
          WHEN NEW.ref LIKE 'files/%' BEGIN SELECT RAISE(ABORT,'Files partition interrupted'); END`
          : 'DROP TRIGGER stop_partition')
      } finally { db.close() }
    }
    return {path,stage,source,options,shares,annex,page,restrict,interrupt,restart,close,
      unchanged:()=>hash()===originalHash,get job(){return job}}
  } catch (error) { close(); throw error }
}
