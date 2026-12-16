import { rehearsal } from './rehearsal.js'
import { check } from './objects.js'
import { distribution } from './metrics.js'

function expectBlocked(work,expected) {
  try {work()}catch(error) {
    if(error.message.includes(expected))return
    throw error
  }
  throw Error('Protection did not activate: '+expected)
}

export function drill() {
  let time=0
  const run=rehearsal({clock:()=>time})
  const start=performance.now()
  const timeline=[]
  const step=name=>timeline.push({step:name,ms:performance.now()-start})
  try {
    const who=role=>run.issue('north',role,role)
    const op=who('operator'),reader=who('reader'),custodian=who('custodian')
    const exporter=who('exporter'),keys=who('keyAdmin'),identity=who('identityAdmin')
    const other=run.issue('south','operator','operator')
    const payload=Buffer.from('Synthetic signed authority')
    for(let i=1;i<=8;i++)run.save(op,i,1,payload,{retentionMs:1000})
    run.save(other,1,1,Buffer.from('Second tenant'))
    check(run.exportOriginal(exporter,1,1).equals(payload),'Export failed')
    expectBlocked(()=>run.exportOriginal(reader,1,1),'Access denied')
    expectBlocked(()=>run.rotate(op),'Access denied')
    step('Nine dual-copy acknowledgements')
    run.replicate(op)
    run.rotate(keys)
    step('Encrypted copies verified after key rotation')
    const times=[]
    const indexed=run.rebuild(op,()=>{
      const before=performance.now()
      check(run.read(reader,1,1).equals(payload),'Direct read interrupted')
      times.push(performance.now()-before)
    })
    check(indexed===8&&run.search(reader,1,1),'Index unavailable')
    for(const kind of ['ETL','recognition','search'])run.enqueue(op,kind,'same-job')
    run.enqueue(other,'ETL','same-job')
    expectBlocked(()=>run.work(op,1,true),'Interrupted after effect')
    run.work(op,3)
    run.work(other,1)
    const jobs=run.audit()
    check(jobs.completed===4&&jobs.effects===4&&jobs.attempts===5,'Duplicate workflow effect')
    step('Index rebuilt with direct reads and a retried worker')
    const faults=[]
    for(const name of ['catalogue','storage','key','queue','model']) {
      run.fail(name)
      if(name==='queue')expectBlocked(()=>run.work(op,1),'queue unavailable')
      else if(name==='model')check(!run.model('How much notice do we need?').accepted,'Unsafe model response')
      else expectBlocked(()=>run.read(reader,1,1),name+' unavailable')
      run.fail(name,false)
      check(run.read(reader,1,1).equals(payload),'Read failed after fault')
      faults.push(name)
      step(name+' fault contained')
    }
    run.hold(custodian,1,1,true)
    run.revoke(identity,'reader')
    time=1500
    expectBlocked(()=>run.dispose(custodian,1,1),'Preservation required')
    run.dispose(custodian,2,1)
    run.fail('primary')
    expectBlocked(()=>run.read(op,1,1),'primary unavailable')
    const mirror=run.recover(op,'mirror')
    check(!mirror.missing.length && mirror.restored===8,'Missing acknowledged revision')
    step('Mirror open after journal replay')
    const standby=run.recover(op,'standby')
    for(const token of [op,other])check(run.read(token,1,1).length>0,'Tenant read failed')
    expectBlocked(()=>run.read(reader,1,1),'Access denied')
    expectBlocked(()=>run.read(op,2,1),'Record unavailable')
    expectBlocked(()=>run.dispose(custodian,1,1),'Preservation required')
    check(standby.restored===8&&!standby.missing.length,'Standby count mismatch')
    step('Standby opened with disposal, revocation and hold enforced')
    return {faults,mirror,standby,jobs:run.audit(),reads:distribution(times),timeline,gate:'OPEN'}
  } finally {run.close()}
}
