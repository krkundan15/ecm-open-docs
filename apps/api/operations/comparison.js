import { digest } from '../documents.js'
import { check } from './objects.js'

// Two arms of the same local implementation validate the measurement method.
// No evidence from these arms can satisfy a replacement decision.
export const thresholds=Object.freeze({readP99:.20,recoveryMs:.25,statementsPerHour:.20,pageP99:.20})
function random(seed) {
  let state=seed>>>0
  return ()=>((state=(Math.imul(state,1664525)+1013904223)>>>0)/4294967296)
}
export function protocol(pairs=6) {
  check(Number.isInteger(pairs)&&pairs>=2&&pairs<=20,'Invalid pair count')
  const seed=821047
  const next=random(seed)
  const schedule=['fresh','warm'].flatMap(mode=>Array.from({length:pairs},(_,index)=>({
    mode,index,order:next()<.5?['control','trial']:['trial','control']
  })))
  for(let i=schedule.length-1;i>0;i--) {
    const j=Math.floor(next()*(i+1));[schedule[i],schedule[j]]=[schedule[j],schedule[i]]
  }
  const plan={seed,pairs,schedule,thresholds,arms:'ContentDesk self-comparison',runtime:process.version,
    client:'Serial in-process Node client',protection:'Two encrypted cell copies and an authenticated SQLite backup',
    generativeAI:false,requests:100,statements:32,pagesEach:3,bootstrap:2000,
    cache:'Fresh fixture or explicit warm-up. OS caches uncontrolled.',matchedCostUSD:null}
  return {...plan,hash:digest(JSON.stringify(plan))}
}
export function confidence(pairs,metric,seed=821047) {
  check(Object.hasOwn(thresholds,metric)&&pairs.length>=2,'Insufficient paired evidence')
  const deltas=pairs.map(({control,trial})=>{
    const a=control?.[metric],b=trial?.[metric]
    check([a,b].every(v=>Number.isFinite(v)&&v>0),'Missing or invalid observation')
    return metric==='statementsPerHour'?b/a-1:1-b/a
  })
  const mean=a=>a.reduce((s,x)=>s+x,0)/a.length
  const draw=random(seed)
  const samples=Array.from({length:2000},()=>mean(deltas.map(()=>deltas[Math.floor(draw()*deltas.length)])))
  samples.sort((a,b)=>a-b)
  const lower95=samples[99]
  return {estimate:mean(deltas),lower95,required:thresholds[metric],clears:lower95>=thresholds[metric]}
}
export function evaluate(plan,rows) {
  const frozen=protocol(plan.pairs)
  check(JSON.stringify(plan)===JSON.stringify(frozen),'Plan changed')
  check(rows.length===plan.schedule.length,'Incomplete comparison')
  const strata=[]
  for(const [i,pair] of rows.entries()) {
    const expected=plan.schedule[i]
    check(pair.mode===expected.mode&&pair.index===expected.index&&pair.order.join()===expected.order.join(),'Order changed')
    for(const arm of expected.order) {
      const row=pair[arm]
      check(row?.requests===plan.requests && row.statements===plan.statements && row.pages===plan.pagesEach*plan.statements &&
        row.cents===150*plan.statements*(plan.statements+1)+6*plan.statements &&
        row.work?.linkedRevision===1 && row.work.events===2 && row.work.checkoutConflict===true && row.work.aclDenied===true &&
        [row.nativeReadP99,row.nativePageP99,row.zoneMs,row.ingestionMs].every(v=>Number.isFinite(v)&&v>0) &&
        row.errors===0 && row.plan===plan.hash && row.reconciled===true,'Unmatched work or failure')
    }
  }
  for(const mode of ['fresh','warm']) {
    const set=rows.filter(p=>p.mode===mode)
    const metrics=Object.fromEntries(Object.keys(thresholds).map(k=>[k,confidence(set,k,plan.seed)]))
    strata.push({mode,pairs:set.length,metrics})
  }
  return {strata,confidenceMethod:'One-sided lower 95% percentile bootstrap of mean paired improvements, by cache condition',
    gate:'OPEN',decision:'Continue coexistence',eligible:false,
    missing:['Independently reviewed plan and supported cell limit','Matched working and archive baselines',
      'Controlled cold caches and equal successful throughput','Equivalent cost, error rates and all in-use integrations',
      'Production render fidelity and independent release decision']}
}
