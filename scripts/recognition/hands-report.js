import assert from 'node:assert/strict'
import {readFileSync,writeFileSync} from 'node:fs'
import {digest} from '../../apps/api/documents.js'
import {render,crop,toImage} from '../../apps/api/ocr/render.js'
import {compare,linesOf} from './letter-score.js'

const base='docs/native-recognition/hands/'
const folder=process.argv.includes('--archive')?base:'.local/recognition/hands/'
const first=process.argv.includes('--first')
const previous=JSON.parse(readFileSync(base+'first-test.json'))
const {records,historical,engine}=first?previous:JSON.parse(readFileSync(folder+'paired.json'))
assert.equal(records.length,first?48:32)
assert.equal(historical.length,first?132:180)
const seen=new Set([...JSON.parse(readFileSync(base+'development.json')).records,
  ...(first?[]:previous.records)].map(r=>r.style))
const styles=[...new Set(records.map(p=>p.style))]
const metric=pages=>{
  const x=compare(pages)
  return {...x,style:pages[0].style,novel:!seen.has(pages[0].style),family:pages[0].family}
}
const examples=[]
const pdf=first?'cursive-writers.pdf':'cursive-transfer.pdf'
const source=readFileSync('examples/recognition/'+pdf)
for(const r of records) {
  assert.equal(digest(source),r.pdf)
  const raster=await render(source,r.page)
  assert.equal(raster.sha256,r.png)
  for(const {truth,from,to,status,i,fields} of linesOf(r)) {
    if(!truth && status==='Correct')continue
    for(const f of fields)assert.equal(digest(crop(raster,f.box).gray),f.cropHash)
    const h=r.height/r.rows.length
    const box=fields.length===1?fields[0].box:[0,i*h,r.width,h]
    const png=(await toImage(crop(raster,box)).png().toBuffer()).toString('base64')
    const raw=key=>fields.map(f=>f.readings[key]).filter(Boolean).join(' ')
    const edits=fields.flatMap(f=>f.decoding.loop?.edits??[])
    examples.push({style:r.style,kind:r.kind,status,truth,from,to,png,page:r.page,row:i+1,
      raw:raw('PP-OCRv6'),second:raw('TrOCR base'),variant:r.variant,edits})
  }
}
const data={engine,examples,pdf,first,all:metric(records),groups:styles.map(style=>metric(records.filter(r=>r.style===style))),
  names:metric(records.filter(r=>r.kind==='names')),phrases:metric(records.filter(r=>r.kind==='phrases')),
  novel:metric(records.filter(r=>!seen.has(r.style))),pen:metric(records.filter(r=>r.family!=='font')),
  fonts:metric(records.filter(r=>r.family==='font')),
  old:metric(historical.filter(r=>r.cohort.startsWith('blind')))}
const html=readFileSync('scripts/recognition/hands-report.html','utf8')
writeFileSync(folder+(first?'first.html':'index.html'),html.replace('@@data@@',()=>JSON.stringify(data).replaceAll('<','\\u003c')))
for(const s of [...data.groups,data.all,data.names,data.phrases,data.novel,data.pen,data.fonts,data.old])
  console.log(s.style,s.before.correct,s.after.correct,s.after.present,s.before.ce,s.after.ce,s.before.ec,s.after.ec,
    s.fixed,s.regressed,s.after.invented)
