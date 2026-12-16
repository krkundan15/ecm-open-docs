import { digest } from '../apps/api/documents.js'
import { recognise, scan, recaptureNotice } from '../apps/api/recognition.js'

export function interval(correct,n) {
  const p=correct/n,z=1.96,den=1+z*z/n
  const mid=(p+z*z/(2*n))/den
  const margin=z*Math.sqrt(p*(1-p)/n+z*z/(4*n*n))/den
  return [Math.max(0,mid-margin),Math.min(1,mid+margin)]
}

// Each held-out family contributes one scored value per class. No related
// version is used for tuning. The label is never embedded in the raster.
export function benchmark(cohort=0,{recapture=false}={}) {
  const labels=[],results=[]
  for(const kind of ['notice','amount','absent','degraded','handwriting']) {
    let correct=0,missed=0,invented=0,corrections=0,mandatory=0,retries=0,single=0
    const n=100
    for(let i=0;i<n;i++) {
      const family=kind+'-holdout-'+cohort+'-'+i
      const notice=(10+((i+cohort)*17)%89)+' DAYS BEFORE RENEWAL'
      const amount=(500+i*73+cohort*50000+results.length*9000)+' CENTS'
      const hand=String(10+((i+cohort)*11)%89)
      const target=kind==='absent'?'':kind==='amount'?amount:kind==='handwriting'?hand:notice
      const page=scan({notice:kind==='absent'?'':notice,amount,hand,rotation:i%4,skew:(i%3)-1,
        seed:i,noise:kind==='degraded'?9:0,damage:kind==='degraded' && i%10===0})
      const result=recognise(page)
      const field=result.fields[kind==='amount'?1:kind==='handwriting'?2:0]
      let observed=field.value,secondHash
      if(observed===target)single++
      if(recapture && kind==='degraded' && observed.includes('?')) {
        // Independent pass of the synthetic scanner using the source form, never the score.
        const second=scan({notice,amount,hand,rotation:(i+1)%4,skew:1-(i%3),noise:3,seed:i+101+cohort})
        const recovery=recaptureNotice(page,second)
        retries++
        secondHash=recovery.secondHash
        observed=recovery.value
      }
      if(observed===target)correct++
      else if(!observed)missed++
      else if(!target)invented++
      else corrections++
      if(field.hand) mandatory++
      labels.push({family,kind,language:'en-AU',target,first:field.value,observed,secondHash,sha256:digest(Buffer.from(page,'base64'))})
    }
    results.push({kind,language:'en-AU',n,correct,single,retries,missed,invented,corrections,mandatory,
      exact:correct/n,interval95:interval(correct,n),missRate:missed/n,correctionRate:corrections/n,
      disposition:kind==='handwriting'?'Human confirmation':correct/n>=0.98?'Local target met':'Manual only'})
  }
  return {dataset:digest(JSON.stringify(labels)),labels,results}
}
if(import.meta.main) console.table(benchmark().results)
