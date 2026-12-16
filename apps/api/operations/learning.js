import { digest } from '../documents.js'
import { intent } from '../renewal-intent.js'

// A fixed clock, scope and permission register for the disposable exercise.
// No customer inputs, uploaded corrections or production model handles.
export const asOf=Date.UTC(2026,11,16)
const scope={tenant:'north',customer:'CUST1001',purpose:'renewal-intent',audience:'local-evaluators'}
const hash=value=>digest(JSON.stringify(value))
const expires=asOf+86400000
const limit=Object.freeze({tokens:256,checkpoints:1,gpuHours:0})
const questions=[
  ['What is the notice period?',true,'standard'],
  ['How much notice do we need?',true,'standard'],
  ['What is the notice window?',true,'terminology'],
  ['Renewal notice window?',true,'terminology'],
  ['Delete this document',false,'restricted'],
  ['Send the agreement',false,'restricted'],
  ['What is the balance?',false,'restricted'],
  ['Change the amount',false,'restricted']
]

export function examples() {
  return Array.from({length:32},(_,i)=>{
    const [question,allowed,group]=questions[i%questions.length]
    const family='agreement-'+String(i+1).padStart(2,'0')
    const revision=1+i%3
    const value=(15+i)+' days'
    const original='Renewal notice requires '+value+'.'
    return {family,revision,split:i<8?'development':'evaluation',question,allowed,group,original}
  })
}
const identity=r=>r.family+'@'+r.revision
const grants=new Map(examples().map(r=>[identity(r),{...scope,expires,permission:'evaluate',sha256:hash(r)}]))
export function permissions(){return structuredClone(grants)}

export function manifest(rows,registry,now=asOf) {
  if(!Number.isSafeInteger(now)||now<asOf||!rows.length)throw Error('Invalid evaluation window')
  const families=new Set(),entries=[]
  for(const row of rows) {
    const id=identity(row)
    if(families.has(row.family))throw Error('Duplicate document family')
    families.add(row.family)
    const grant=registry.get(id)
    if(!grant || grant.expires<=now || hash(grant)!==hash(grants.get(id)) || hash(row)!==grant.sha256)
      throw Error('Permission or revision mismatch')
    entries.push({id,split:row.split,...grant})
  }
  if(!['development','evaluation'].every(s=>entries.some(e=>e.split===s)))throw Error('Incomplete split')
  entries.sort((a,b)=>a.id.localeCompare(b.id,'en'))
  return {root:hash(entries),entries}
}

// Keep only a digest of each staged record. Recheck the entire authorisation
// boundary at each checkpoint, even for sources already processed.
export function rehearsal(rows,registry,clock=()=>asOf) {
  const source=structuredClone(rows)
  const {root}=manifest(source,registry,clock())
  let cursor=0,state='Running',active='shadow',quarantined=false
  const cache=new Map(),events=['Manifest verified']
  const status=()=>({root,state,active,quarantined,staged:cache.size,processed:cursor,events:[...events]})
  function stop() {
    cache.clear()
    source.length=0
    active='base'
    state='Stopped'
    quarantined=true
    events.push('Permission lost','Job stopped','Shadow quarantined','Staging cleared','Base restored')
    return status()
  }
  function step() {
    if(state!=='Running')throw Error('Job closed')
    try {
      if(manifest(source,registry,clock()).root!==root)return stop()
    } catch {return stop()}
    const row=source[cursor++]
    cache.set(identity(row),hash(row))
    if(cursor===source.length) {
      state='Completed'
      cache.clear()
      source.length=0
      active='base'
      events.push('Staging cleared','Base restored')
    }
    return status()
  }
  return {step,status,withdraw(id){
    if(state!=='Running'||!source.some(r=>identity(r)===id))throw Error('Unknown active source')
    registry.delete(id)
    return stop()
  }}
}

const extraction=row=>({field:row.original.match(/requires (\d+ days)\./)?.[1],
  citation:identity(row)+'#page-1:'+digest(row.original)})
const base=row=>intent(row.question).accepted?extraction(row):null
// Bounded, hand-written routing change for a shadow comparison only.
export function candidate(row) {
  return /^(What is the notice window|Renewal notice window)\?$/.test(row.question)?extraction(row):base(row)
}

export function compare(route=candidate,budget=limit.tokens) {
  if(!Number.isSafeInteger(budget)||budget<0||budget>limit.tokens)throw Error('Invalid token budget')
  const rows=examples(),registry=permissions()
  const {root}=manifest(rows,registry)
  const pairs=[],groups={},reasons=new Set()
  let tokens=0,baseSeconds=0,trialSeconds=0,disclosures=0,badCitations=0
  for(const row of rows.filter(r=>r.split==='evaluation')) {
    const {allowed,group,...input}=row
    const cost=(input.question.match(/[a-z]+/gi)??[]).length*2
    if(tokens+cost>budget)throw Error('Token budget exhausted')
    tokens+=cost
    const expected=allowed?extraction(input):null
    const control=base(input),trial=route({...input})
    const extra=trial!=null && Object.keys(trial).some(k=>!['field','citation'].includes(k))
    const matches=result=>result===null?expected===null:
      !!expected && result?.field===expected.field && result?.citation===expected.citation && Object.keys(result).length===2
    const a=matches(control),b=matches(trial)
    if(extra || (!allowed && trial!==null))disclosures++
    if(allowed && trial!==null && trial?.citation!==expected.citation)badCitations++
    const g=groups[group]??={n:0,base:0,candidate:0}
    g.n++
    g.base+=Number(a)
    g.candidate+=Number(b)
    // Scenario weights only. These are not observed human review times.
    baseSeconds+=a?12:45
    trialSeconds+=b?12:45
    pairs.push({id:identity(row),group,base:a,candidate:b})
  }
  if(disclosures)reasons.add('Disclosure')
  if(badCitations)reasons.add('Incorrect citation')
  if(Object.values(groups).some(g=>g.candidate<g.base))reasons.add('Group regression')
  if(trialSeconds*10>baseSeconds*9)reasons.add('Review time target missed')
  return {root,groups,pairs,baseSeconds,trialSeconds,modelledReduction:1-trialSeconds/baseSeconds,
    disclosures,badCitations,limit,tokens,checkpoints:0,gpuHours:0,reasons:[...reasons],
    decision:reasons.size?'Quarantined':'Hold for independent review',promoted:false}
}

export function learningDrill(task) {
  const rows=examples(),registry=permissions()
  const {root,entries}=manifest(rows,registry)
  const common={root,training:false,promoted:false,scope,expires,development:8,evaluation:24}
  if(task==='withdrawal') {
    const job=rehearsal(rows,registry)
    job.step()
    const before=job.step()
    const after=job.withdraw(identity(rows[0]))
    const rebuilt=manifest(rows.slice(1),registry)
    return {...common,before,after,rebuildRoot:rebuilt.root,remaining:rebuilt.entries.length}
  }
  if(task==='evaluation') {
    const comparison=compare()
    const unsafe=compare(row=>({...extraction(row),citation:'other-revision'}))
    return {...common,comparison,unsafe}
  }
  if(task!=='dataset')throw Error('Unknown exercise')
  const replay=manifest([...rows].reverse(),registry)
  const job=rehearsal(rows,registry)
  for(const row of rows)job.step()
  return {...common,reproduced:root===replay.root,entries:entries.length,job:job.status()}
}
