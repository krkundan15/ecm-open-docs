import { auditScans } from './phase7-scans.js'
import { noticeLab,verifyNotice } from '../apps/api/operations/notice-source.js'
import { check } from '../apps/api/operations/objects.js'

export function scanAudit() {
  const lab=noticeLab()
  const {original}=auditScans()
  const cohorts=original.map(({cohort,dataset,unchanged,cases,retries})=>{
    const rows=cases.map((row,i)=>{
      // Counterfactual source availability on byte-identical synthetic inputs.
      // Only the scorer consumes the held-out target. The separate issuer knows
      // its own printed value by construction, so it is never scored as OCR.
      const scope={tenant:'north',customer:'CUST1001',document:'sample-'+(cohort*100+i),revision:1,page:1}
      const native={notice:(10+((i+cohort)*17)%89)+' DAYS BEFORE RENEWAL',amount:(27500+i*73+cohort*50000)+' CENTS',
        hand:String(10+((i+cohort)*11)%89),rotation:i%4,skew:(i%3)-1,seed:i,noise:9,damage:i%10===0}
      const {image,proof}=lab.issue(scope,native)
      const verified=verifyNotice(image,scope,proof,lab.trust)
      check(verified.pageHash===row.sha256 && verified.raw===row.observed,'Frozen raster or reading changed')
      return {...row,source:verified.source,manual:verified.manual,sourceHash:verified.sourceHash}
    })
    const correct=rows.filter(r=>r.target===r.observed).length
    const supported=rows.filter(r=>r.target!==r.observed&&r.source===r.target).length
    return {cohort,dataset,unchanged,n:rows.length,correct,supported,retries,rows}
  })
  const n=cohorts.reduce((s,c)=>s+c.n,0),correct=cohorts.reduce((s,c)=>s+c.correct,0)
  return {n,correct,needed:Math.ceil(n*.98)-correct,recaptures:cohorts.reduce((s,c)=>s+c.retries,0),
    supportedBySyntheticSource:cohorts.reduce((s,c)=>s+c.supported,0),gate:correct/n>=.98?'Target met':'OPEN',cohorts}
}
