import assert from 'node:assert/strict'
import { scan,recognise,width,height } from '../apps/api/recognition.js'
import { digest } from '../apps/api/documents.js'
import { auditScans } from './phase7-scans.js'

// Independent challenge. One raster per case, all 90 periods, both slots,
// every adjacent column pair. The reader receives only the damaged pixels.
export function columnTrial() {
  const trials=[]
  for(let days=10;days<=99;days++)for(let slot=0;slot<2;slot++)for(let start=0;start<4;start++) {
    const target=days+' DAYS BEFORE RENEWAL'
    const rotation=(days+start)%4,skew=(days+slot)%3-1
    const pixels=Buffer.from(scan({notice:target,rotation,skew}),'base64')
    const left=83+6*slot+2*skew+start
    for(let y=64;y<=70;y++)for(let x=left;x<left+2;x++) {
      const at=[y*width+x,x*height+height-1-y,(height-1-y)*width+width-1-x,(width-1-x)*height+y][rotation]
      pixels[at]=1
    }
    const page=pixels.toString('base64')
    const previous=recognise(page,{repairColumns:false}).fields[0].value
    const {value,state}=recognise(page).fields[0]
    trials.push({slot,start,sha256:digest(pixels),target,previous,value,state})
  }
  return {n:trials.length,previous:trials.filter(t=>t.previous===t.target).length,
    correct:trials.filter(t=>t.value===t.target).length,wrong:trials.filter(t=>!t.value.includes('?')&&t.value!==t.target).length,
    manual:trials.filter(t=>t.state==='Uncertain').length,trials}
}

export function originalTrial() {
  const {original}=auditScans()
  for(const c of original) {
    assert.ok(c.unchanged && c.retries===0 && c.cases.length===100)
    assert.ok(c.cases.every(r=>!r.secondHash && r.observed===r.first))
    assert.ok(c.failed.every(r=>r.identicalAlternatives===9))
  }
  const correct=original.reduce((sum,c)=>sum+c.correct,0)
  return {correct,n:400,needed:Math.max(0,392-correct),recaptures:0,gate:original.every(c=>c.exact>=.98)?'Target met':'OPEN',original}
}
