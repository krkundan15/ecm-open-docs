import { digest } from '../apps/api/documents.js'
import { scan,recognise,daysInWords } from '../apps/api/recognition.js'
import { benchmark,interval } from './phase4-quality.js'

function compare(cohort,cases) {
  const n=cases.length
  const correct=cases.filter(c=>c.target===c.observed).length
  const missing=cases.filter(c=>!c.observed).length
  return {cohort,n,baseline:cases.filter(c=>c.target===c.raw).length,correct,
    exact:correct/n,interval95:interval(correct,n),missRate:missing/n,correctionRate:(n-correct-missing)/n,
    unresolved:cases.filter(c=>!c.observed || c.observed.includes('?')).length,recaptures:0,cases}
}

// Evaluate unchanged Phase 4 images first. Separately compare two layouts on
// matched, fresh examples, each processed in one call from a single raster.
export function singleScans() {
  const original=[0,1,2,3].map(cohort=>{
    const data=benchmark(cohort,{recapture:false})
    return {cohort,dataset:data.dataset,...data.results.find(r=>r.kind==='degraded'),
      cases:data.labels.filter(r=>r.kind==='degraded')}
  })
  const paired=[]
  for(const cohort of [4,5]) {
    const cases=[]
    for(let i=0;i<100;i++) {
      const days=10+((i+cohort)*17)%89
      const target=days+' DAYS BEFORE RENEWAL'
      const input={notice:target,amount:(500+i*73+cohort*50000)+' CENTS',
        rotation:i%4,skew:(i%3)-1,seed:i,noise:9,damage:i%10===0}
      const baseline=scan(input)
      const revised=scan({...input,words:daysInWords(days)})
      const raw=recognise(baseline).fields[0].value
      const revisedResult=recognise(revised)
      const observed=revisedResult.samePage?.value??null
      cases.push({family:'single-'+cohort+'-'+i,target,raw,observed,
        oldHash:digest(Buffer.from(baseline,'base64')),newHash:digest(Buffer.from(revised,'base64'))})
    }
    paired.push(compare(cohort,cases))
  }
  // Compare both readers on identical rasters with partial, rather than total, occlusion.
  function streakTest(cohort,everyPage) {
    const cases=Array.from({length:100},(_,i)=>{
      const target=(10+((i+cohort)*17)%89)+' DAYS BEFORE RENEWAL'
      const streak=everyPage||i%10===0?[(i+cohort)%7]:[]
      const data=scan({notice:target,amount:(500+i*73+cohort*50000)+' CENTS',
        rotation:i%4,skew:(i%3)-1,seed:i,noise:9,streak})
      return {family:'partial-'+cohort+'-'+i,target,streak,hash:digest(Buffer.from(data,'base64')),
        raw:recognise(data,{repairStreaks:false}).fields[0].value,observed:recognise(data).fields[0].value}
    })
    return compare(cohort,cases)
  }
  const partial=[6,7].map(c=>streakTest(c,false))
  const streaks=[8,9].map(c=>streakTest(c,true))
  // A proof of ambiguity. Nine distinct source quantities can become the same raster.
  const alternatives=Array.from({length:9},(_,i)=>scan({notice:(i+1)+'0 DAYS BEFORE RENEWAL',damage:true}))
  return {original,paired,partial,streaks,ambiguity:{differentNotices:alternatives.length,
    uniqueImages:new Set(alternatives).size,read:recognise(alternatives[0]).fields[0].value}}
}
