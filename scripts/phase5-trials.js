// The plan and scorer never create participants or infer missing outcomes.
export const plan=Array.from({length:12},(_,i)=>({
  participant:'Officer-'+(i+1),firstTask:i%2?'clause':'filing',
  filingFirst:i%4<2?'ContentDesk':'Box',clauseFirst:i%4<2?'Current':'ContentDesk'
}))

export function score(rows) {
  function median(values) {
    const sorted=values.toSorted((a,b)=>a-b)
    return (sorted[5]+sorted[6])/2
  }
  return ['filing','clause'].map(task=>{
    const cases=rows.filter(r=>r.task===task)
    const participants=new Set(cases.map(r=>r.participant))
    if(cases.length!==12||!plan.every(p=>participants.has(p.participant)))
      return {task,status:'Untested',pairs:participants.size}
    for(const r of cases) {
      const slot=plan.find(p=>p.participant===r.participant)
      if(slot[task+'First']!==r.first || ![r.baselineMs,r.contentDeskMs].every(v=>Number.isSafeInteger(v)&&v>0) ||
        ![r.wrong,r.baselineWrong,r.disclosures].every(v=>Number.isSafeInteger(v)&&v>=0) ||
        typeof r.unaided!=='boolean') throw Error('Incomplete paired trial.')
    }
    const sum=key=>cases.reduce((n,r)=>n+Number(r[key]),0)
    const reduction=1-median(cases.map(r=>r.contentDeskMs))/median(cases.map(r=>r.baselineMs))
    const pass=sum('unaided')>=11 && reduction>=0.25 && sum('disclosures')===0 && sum('wrong')<=sum('baselineWrong')
    return {task,status:pass?'Target met':'Miss',pairs:12,unaided:sum('unaided'),reduction,
      wrong:sum('wrong'),baselineWrong:sum('baselineWrong'),disclosures:sum('disclosures')}
  })
}
