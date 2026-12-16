import { fleet } from './cells.js'
import { check } from './objects.js'
import { distribution,meetsTarget } from './metrics.js'
import { scan } from '../recognition.js'
import { digest } from '../documents.js'

const now=()=>performance.now()
const tenants=['north','south']
const text=(tenant,shard,id,v)=>Buffer.from(['renewal',tenant,shard,id,v].join(' '))
const p95=a=>a.toSorted((x,y)=>x-y)[Math.ceil(a.length*.95)-1]??null
function blocked(task,reason) {
  try{task()}catch(e){if(e.message===reason)return;throw e}
  throw Error('Expected '+reason)
}
export function capacity({extended=false}={}) {
  const steps=extended?[100,400,1250]:[20,40,80]
  const rounds=extended?60:12
  const limit=128
  const f=fleet({maxPending:limit})
  const stages=[],journeys=[],latency=[],backlog=[]
  let previous=0,partialChecks=0,pages=0,checks=0
  const samples=Object.fromEntries(tenants.map(t=>[t,{metadata:[],reads:[],search:[],index:[],isolation:[]}]))
  function read(tenant,shard,id=1,v=1,incident=false) {
    const a=f.access(tenant,shard),s=samples[tenant]
    const expected=text(tenant,shard,id,v)
    let start=now()
    const info=a.metadata(id,v)
    s.metadata.push(now()-start)
    start=now()
    const data=a.read(id,v)
    const ms=now()-start
    s.reads.push(ms)
    if(incident)s.isolation.push(ms)
    check(data.equals(expected)&&digest(expected)===info.sha256,'Verified delivery mismatch')
    return info.evidence
  }
  function query(tenant,incomplete=false) {
    const start=now()
    const result=f.search(tenant,'renewal')
    const ms=now()-start
    check(result.partial===incomplete,'Incorrect coverage')
    check(result.hits.length===25&&new Set(result.hits.map(r=>r.evidence)).size===25,'Short or duplicate search')
    for(const hit of result.hits)check(f.access(tenant,hit.shard).metadata(hit.id,hit.version).evidence===hit.evidence,'Search scope error')
    if(incomplete)partialChecks++
    else samples[tenant].search.push(ms)
    return result
  }
  function drain(tenant,a) {
    backlog.push({tenant,partition:a.current().p,queued:a.pending()})
    samples[tenant].index.push(...a.drain())
  }
  function night(i) {
    const shard=i%4,tenant=i%5===0?'south':'north'
    const a=f.access(tenant,shard),lease=a.current()
    const n=shard===0?8:2
    for(let j=0;j<n;j++) {
      const id=20000+i*10+j
      a.write(lease,id,1,text(tenant,shard,id,1),{kind:'report'})
      pages++
    }
    const image=scan({notice:'60 DAYS BEFORE RENEWAL',rotation:shard,noise:0})
    const start=now()
    a.write(lease,30000+i,1,Buffer.from(image,'base64'),{kind:'scan'})
    drain(tenant,a)
    check(query(tenant,true).scans===1,'Missing OCR coverage marker')
    check(f.recogniseScan(tenant,shard,30000+i,1)==='60 days before renewal','Recognition mismatch')
    latency.push(now()-start)
    for(let j=0;j<n;j++){read(tenant,shard,20000+i*10+j);checks++}
    for(let j=0;j<4;j++)read('north',j===3?shard:0)
    read('south',shard)
    query(tenant)
  }
  try {
    for(const target of steps) {
      const start=now(),reads=tenants.map(t=>samples[t].reads.length)
      for(let shard=0;shard<4;shard++)for(const tenant of tenants) {
        const a=f.access(tenant,shard),lease=a.current()
        for(let base=previous;base<target;base+=100)f.batch(()=>{
          for(let id=base+1;id<=Math.min(base+100,target);id++)
            a.write(lease,id,1,text(tenant,shard,id,1),{restricted:id%7===0})
          drain(tenant,a)
        })
      }
      const loaded=now()-start
      for(let i=0;i<8;i++)for(const tenant of tenants) {
        read(tenant,i%4)
        query(tenant)
      }
      stages.push({targetPerPartition:target,inventory:f.inventory(),loadMs:loaded,
        writesPerSecond:8*(target-previous)*1000/loaded,
        readRequests:tenants.map((t,i)=>samples[t].reads.length-reads[i])})
      previous=target
    }
    const hot=f.access('north',0)
    const original=read('north',0)
    f.batch(()=>{
      for(let v=2;v<=40;v++)hot.write(hot.current(),1,v,text('north',0,1,v))
      drain('north',hot)
    })
    const large=Buffer.alloc(2000001,32)
    large.write('renewal')
    const scoped=f.access('south',3)
    scoped.write(scoped.current(),50000,1,large)
    drain('south',scoped)
    const largeStart=now()
    check(scoped.read(50000,1).equals(large),'Large read mismatch')
    const largeMs=now()-largeStart
    const nightStart=now()
    for(const [target,v] of [[1,41],[0,42]]) {
      const old=hot.current()
      const during=now()
      const move=f.move(old,target,()=>{
        hot.write(old,1,v,text('north',0,1,v))
        drain('north',hot)
        // Interleave indexing, OCR, reports and verified traffic with an active migration.
        const reindex=f.access('south',2)
        reindex.rebuild()
        if(v===42)for(let i=0;i<rounds/2;i++)if(i%4===2&&i%5===0)f.recogniseScan('south',2,30000+i,1)
        for(let i=0;i<rounds/2;i++)f.batch(()=>night((v-41)*rounds/2+i))
      })
      blocked(()=>hot.write(old,1,v+1,text('north',0,1,v+1)),'Writer fenced')
      check(read('north',0)===original&&move.replayed>0,'Evidence changed')
      read('north',0,1,v)
      // Index copies are rebuilt from originals. OCR coverage stays partial until rerun.
      for(let i=0;i<(v-40)*rounds/2;i++) {
        if(i%4===0&&i%5!==0)f.recogniseScan('north',0,30000+i,1)
      }
      journeys.push({...move,ms:now()-during,oldWriterDenied:true})
    }
    const nightMs=now()-nightStart
    check(checks===pages,'Unreconciled statements')
    const incident=now()
    f.isolate(1)
    blocked(()=>read('north',1),'Cell isolated')
    check(query('north',true).unavailable.includes(1),'No isolation marker')
    for(let i=0;i<50;i++)read('south',2,1,1,true)
    f.isolate(1,false)
    const zone=f.loseZone(0)
    check(read('north',0)===original,'Failed zone read')
    blocked(()=>hot.write(hot.current(),1,43,Buffer.from('blocked')),'Second copy unavailable')
    query('north',true)
    f.restore(0)
    const recoveredMs=now()-incident
    for(const t of tenants)query(t)
    const pressure=f.access('south',1)
    const pressureStart=now()
    f.batch(()=>{
      for(let i=0;i<limit;i++)pressure.write(pressure.current(),40000+i,1,text('south',1,40000+i,1))
      blocked(()=>pressure.write(pressure.current(),41000,1,Buffer.from('overflow')),'Backlog limit')
      read('north',1)
      drain('south',pressure)
    })
    const pressureMs=now()-pressureStart
    const cohorts=tenants.map(tenant=>{
      const s=samples[tenant],metadata=distribution(s.metadata),delivery=distribution(s.reads)
      const index=distribution(s.index),withinFiveMinutes=s.index.filter(x=>x<=300000).length/s.index.length
      const searchP95=p95(s.search)
      const peakPending=Math.max(...backlog.filter(r=>r.tenant===tenant).map(r=>r.queued))
      return {tenant,metadata,delivery,index,withinFiveMinutes,searchP95,searches:s.search.length,
        isolatedPeerReads:distribution(s.isolation),peakPending,withinTargets:meetsTarget(metadata,delivery)&&
        withinFiveMinutes>=.99&&searchP95!==null&&searchP95<=2000&&(!s.isolation.length||distribution(s.isolation).p99ms<=5000)}
    })
    const inventory=f.inventory()
    const revisions=inventory.reduce((n,r)=>n+r.revisions,0)
    check(revisions===previous*8+41+1+pages+rounds+limit,'Missing or repeated revision')
    check(inventory.reduce((n,r)=>n+r.pages,0)===pages,'Report count mismatch')
    return {gate:'OPEN',environment:'Four local cells, two simulated zones, one coordinator',
      candidatePerCell:100000000,validatedLimit:null,costUSD:null,stages,inventory,cohorts,backlog,partialChecks,
      nightly:{pages,verified:checks,ms:nightMs,pagesPerSecond:pages*1000/nightMs,ocr:distribution(latency)},
      large:{bytes:large.length,ms:largeMs},moves:journeys,zone,recoveredMs,
      pressure:{configured:limit,planAt:Math.floor(.7*limit),blockedAt:limit+1,drainAndWriteMs:pressureMs},
      withinTargets:cohorts.every(c=>c.withinTargets)&&zone.ms<=900000&&recoveredMs<=900000}
  } finally {f.close()}
}
