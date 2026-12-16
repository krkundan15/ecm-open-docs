import { scan,recognise,width,height } from '../apps/api/recognition.js'
import { digest } from '../apps/api/documents.js'
import { benchmark,interval } from './phase4-quality.js'

// Phase 6 dataset fingerprints include the original targets, output and page hashes.
const frozen=[
  'd676b90ef96789eb8a662dfd81d7407c34402df3290d4d3e233d38f63ef8e715',
  '8318c5e5088bfa7d61a605f2d66e3508db41c2639d4fe41bb394f3efa629dcb7',
  'c6de8c9c891c43ffb96f3b201dbfe86a221993021b1e03236bca2840655f1b7e',
  '68a6b9a82e78367868b835714ed19f38b5f966654188104918a27d91dbb5d50f'
]
export function auditScans() {
  const original=frozen.map((baseline,cohort)=>{
    const {dataset,labels,results}=benchmark(cohort,{recapture:false})
    const failed=[]
    const cases=labels.filter(r=>r.kind==='degraded')
    for(const [i,row] of cases.entries()) {
      if(row.target===row.observed)continue
      // Change only the hidden digit. Require byte equality to the actual
      // benchmark input for each alternative, including all unrelated fields.
      const hashes=Array.from({length:9},(_,k)=>{
        const raster=scan({notice:(k+1)+row.target.slice(1),amount:(500+i*73+cohort*50000+27000)+' CENTS',
          hand:String(10+((i+cohort)*11)%89),rotation:i%4,skew:(i%3)-1,seed:i,noise:9,damage:i%10===0})
        return digest(Buffer.from(raster,'base64'))
      })
      failed.push({family:row.family,sha256:row.sha256,identicalAlternatives:hashes.filter(h=>h===row.sha256).length})
    }
    return {cohort,dataset,unchanged:baseline===dataset,...results.find(r=>r.kind==='degraded'),cases,failed}
  })
  // Separate stress set. Cover two adjacent rows with no spill into the margins.
  const partial=[10,11,12,13].map(cohort=>{
    const cases=Array.from({length:100},(_,i)=>{
      const target=(10+((i+cohort)*17)%89)+' DAYS BEFORE RENEWAL'
      const rotation=i%4,skew=i%3-1,top=(i+cohort)%6
      const bytes=Buffer.from(scan({notice:target,amount:(3000+i*79)+' CENTS',hand:'75',noise:9,rotation,skew,seed:i}),'base64')
      for(let y=64+top;y<66+top;y++)for(let x=83+2*skew;x<88+2*skew;x++) {
        const address=[y*width+x,x*height+height-1-y,(height-1-y)*width+width-1-x,(width-1-x)*height+y][rotation]
        bytes[address]=1
      }
      const data=bytes.toString('base64')
      const old=recognise(data,{repairBlocks:false}).fields[0].value
      const field=recognise(data).fields[0]
      return {sha256:digest(bytes),target,old,observed:field.value,review:field.state==='Uncertain'}
    })
    const correct=cases.filter(r=>r.observed===r.target).length
    const unknown=cases.filter(r=>r.observed.includes('?')).length
    return {cohort,n:cases.length,correct,unknown,wrong:cases.length-correct-unknown,exact:correct/cases.length,
      interval95:interval(correct,cases.length),previous:cases.filter(r=>r.old===r.target).length,retries:0,cases}
  })
  return {original,partial,gate:original.every(r=>r.exact>=.98)?'Target met':'OPEN'}
}
