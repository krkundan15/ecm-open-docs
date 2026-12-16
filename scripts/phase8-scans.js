import { digest } from '../apps/api/documents.js'
import { scan,recognise,width,height } from '../apps/api/recognition.js'
import { auditScans } from './phase7-scans.js'
import { interval } from './phase4-quality.js'

// Separate sensitivity experiment. No recogniser receives more than one image.
// A less damaged rendering never replaces any original benchmark observation.
export function inspectLoss() {
  const {original}=auditScans()
  const loss=[]
  for(const {cohort,cases} of original)for(const [i,row] of cases.entries()) {
    if(row.target===row.observed)continue
    const raster=scan({notice:row.target,amount:(500+i*73+cohort*50000+27000)+' CENTS',
      hand:String(10+((i+cohort)*11)%89),rotation:i%4,skew:(i%3)-1,seed:i,noise:9,damage:true})
    const sha=digest(Buffer.from(raster,'base64'))
    if(sha!==row.sha256)throw Error('Original image changed')
    const field=recognise(raster).fields[0]
    loss.push({family:row.family,sha,reading:field.value,...field.evidence[0]})
  }
  const sensitivity=[]
  for(const covered of [4,5,6,7]) {
    const rows=[]
    for(let i=0;i<180;i++) {
      const target=(10+i%90)+' DAYS BEFORE RENEWAL'
      const rotation=i%4,skew=i%3-1
      const bytes=Buffer.from(scan({notice:target,rotation,skew,noise:9,seed:i+211}),'base64')
      const top=i<90?64:71-covered
      for(let y=top;y<top+covered;y++)for(let x=83+2*skew;x<88+2*skew;x++) {
        const offset=[y*width+x,x*height+height-1-y,(height-1-y)*width+width-1-x,(width-1-x)*height+y][rotation]
        bytes[offset]=1
      }
      const image=bytes.toString('base64')
      const field=recognise(image).fields[0]
      rows.push({sha:digest(bytes),target,observed:field.value,prior:recognise(image,{deepRepair:false}).fields[0].value,
        manual:field.state==='Uncertain'})
    }
    const correct=rows.filter(r=>r.target===r.observed).length
    const unknown=rows.filter(r=>r.observed.includes('?')).length
    sensitivity.push({covered,n:rows.length,prior:rows.filter(r=>r.prior===r.target).length,
      correct,unknown,incorrect:rows.length-correct-unknown,interval95:interval(correct,rows.length),rows})
  }
  return {original,loss,sensitivity,recaptures:0,gate:original.every(r=>r.exact>=.98)?'Target met':'OPEN'}
}
