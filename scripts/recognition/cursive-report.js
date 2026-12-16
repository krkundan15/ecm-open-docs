import {readFileSync,writeFileSync} from 'node:fs'
import assert from 'node:assert/strict'
import {render,crop,toImage} from '../../apps/api/ocr/render.js'
import {digest} from '../../apps/api/documents.js'
import {score} from './score.js'

const folder=process.argv.includes('--archive')?'docs/native-recognition/cursive':'.local/recognition/cursive'
const {engine,records}=JSON.parse(readFileSync(folder+'/paired.json'))
assert.equal(records.length,48)
const groups={
  original:'Original joined lines', fresh:'New business phrases', controls:'Unusual words and names',
  final:'Final business phrases', names:'Final name checks', fonts:'Script fonts'
}
const percent=n=>n===null?'—':(100*n).toFixed(2).replace(/\.?0+$/,'')+'%'
const cases=[],summary=[],table=[]
for(const [key,name] of Object.entries(groups)) {
  const pages=records.filter(r=>r.cohort===key)
  const before=score(pages,'baseline'),after=score(pages)
  const interim=score(pages.map(r=>({...r,fields:r.fields.map(f=>({...f,value:f.decoding?.withheld?.proposal??f.value}))})))
  const delta=after.correct-before.correct
  summary.push('<tr><th>'+name+'</th><td>'+before.correct+' / '+before.present+'</td><td>'+interim.correct+
    ' / '+interim.present+'</td><td><b>'+after.correct+' / '+after.present+'</b></td><td>'+percent(after.recall)+
    '</td><td>'+(delta>0?'+':'')+delta+'</td><td>'+percent(before.cer)+' → '+percent(after.cer)+'</td></tr>')
  table.push({key,name,before,after,interim})
  for(const r of pages) {
    let raster
    for(const [j,truth] of r.rows.entries()) {
      const matches=r.fields.filter(f=>Math.floor((f.box[1]+f.box[3]/2)*r.rows.length/r.height)===j)
      const from=matches.map(f=>f.baseline).filter(Boolean).join(' ')
      const to=matches.map(f=>f.value).filter(Boolean).join(' ')
      const held=matches.find(f=>f.decoding?.withheld)?.decoding.withheld.proposal
      if(!held && from===truth && to===truth)continue
      if(!raster) {
        const pdf=readFileSync('examples/recognition/'+r.file+'.pdf')
        assert.equal(digest(pdf),r.pdf)
        raster=await render(pdf,r.page)
        assert.equal(raster.sha256,r.png)
      }
      const h=r.height/r.rows.length
      const box=matches.length===1?matches[0].box:[0,h*j,r.width,h]
      const png=await toImage(crop(raster,box)).png().toBuffer()
      const status=held?'Protected':to===truth?'Fixed':from===truth?'Regressed':'Unresolved'
      cases.push({name,key,from,to,truth,held,status,file:r.file,page:r.page,row:j+1,
        raw:matches.map(f=>f.readings['TrOCR base']).join(' '),png:png.toString('base64')})
    }
  }
}
const [old]=table
const count=status=>cases.filter(c=>c.status===status).length
const template=readFileSync('scripts/recognition/cursive-report.html','utf8')
const parts={engine,summary:summary.join(''),cases:JSON.stringify(cases).replaceAll('<','\\u003c'),
  before:percent(old.before.recall),after:percent(old.after.recall),
  edits:old.before.edits+' → '+old.after.edits,
  fixed:count('Fixed'),regressed:count('Regressed'),protected:count('Protected'),
  unresolved:count('Unresolved'),count:cases.length,
  blank:table.reduce((n,{after:s})=>n+s.count-s.present,0),
  invented:table.reduce((n,{after:s})=>n+s.invented,0)}
writeFileSync(folder+'/index.html',template.replace(/@@(\w+)@@/g,(_,k)=>parts[k]))
console.table(table.map(({name,before,after,interim})=>({name,before:before.correct,interim:interim.correct,
  after:after.correct,total:after.present,proposed:after.proposed,edits:after.edits,chars:after.chars})))
console.log('Saved',folder+'/index.html')
