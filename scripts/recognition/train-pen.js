// Learn only from the earlier labelled crops. No generator or test pages are inputs.
import assert from 'node:assert/strict'
import {readFileSync,writeFileSync,mkdirSync} from 'node:fs'
import {describe,align,sample,positions,stations} from '../../apps/api/ocr/pen.js'
import {render,crop} from '../../apps/api/ocr/render.js'
import {digest} from '../../apps/api/documents.js'

const data=[]
const {records}=JSON.parse(readFileSync('docs/native-recognition/cursive/paired.json'))
for(const r of records.filter(r=>['fresh','controls','original'].includes(r.cohort))) {
  assert.ok(['cursive-stress','cursive-validation'].includes(r.file))
  const bytes=readFileSync('examples/recognition/'+r.file+'.pdf')
  assert.equal(digest(bytes),r.pdf)
  const page=await render(bytes,r.page)
  assert.equal(page.sha256,r.png)
  for(const {box} of r.fields) {
    const text=r.rows[Math.floor((box[1]+box[3]/2)*r.rows.length/r.height)]
    const frames=describe(crop(page,box),text.length)
    assert.ok(frames && /^[a-z ]+$/.test(text))
    data.push({text,frames})
  }
}
assert.equal(data.length,100)
const alphabet='abcdefghijklmnopqrstuvwxyz '
const byLetter=fn=>Object.fromEntries(Array.from(alphabet,c=>[c,fn(c)]))
// Start with approximate narrow, wide and ordinary widths. Re-estimate both
// the widths and the distributions of stroke gradients after each alignment.
const model=byLetter(c=>({width:'ilj'.includes(c)?6:'mw'.includes(c)?16:'tf'.includes(c)?8:10}))
for(let pass=0;pass<12;pass++) {
  const examples=byLetter(()=>[])
  for(const {frames,text} of data) {
    const initial=positions(model,text)
    const fit=pass?align(model,frames,text):null
    if(pass)assert.ok(fit)
    for(const [i,char] of [...text].entries()) {
      const {start,end}=fit?.path[i]??{start:initial[i],end:initial[i+1]}
      examples[char].push({width:end-start,shape:Array.from({length:stations},(_,s)=>sample(frames,start,end,s))})
    }
  }
  for(const c of alphabet) {
    const items=examples[c]
    const mean=fn=>items.reduce((a,b)=>a+fn(b),0)/items.length
    model[c]={width:mean(item=>item.width),
      shape:items[0].shape.map((row,s)=>row.map((_,b)=>mean(item=>item.shape[s][b])))}
  }
}
const json=JSON.stringify(model,(_,v)=>typeof v==='number'?+v.toFixed(4):v)
mkdirSync('.local/recognition',{recursive:true})
const target=process.argv.includes('--install')?'apps/api/ocr/pen-profile.json':'.local/recognition/pen-profile.json'
writeFileSync(target,json+'\n')
console.log(data.length,'training lines, profile SHA-256',digest(json),target)
