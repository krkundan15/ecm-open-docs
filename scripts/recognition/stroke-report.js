import {readFileSync,writeFileSync} from 'node:fs'
import assert from 'node:assert/strict'
import {digest} from '../../apps/api/documents.js'
import {render,crop,toImage} from '../../apps/api/ocr/render.js'
import {score} from './score.js'

const folder=process.argv.includes('--archive')?'docs/native-recognition/strokes':'.local/recognition/strokes'
const {records,engine}=JSON.parse(readFileSync(folder+'/paired.json','utf8'))
assert.equal(records.length,96)
const groups=[
  ['New business phrases',['blindBusiness']],['New names',['blindNames']],
  ['Earlier 40 lines',['final','names']],['Development phrases',['business']],
  ['Development names',['recipients']],['Training lines',['original','fresh','controls']],['Script fonts',['fonts']]
]
const percent=n=>(100*n).toFixed(2).replace(/\.?0+$/,'')+'%'
const cases=[],summary=[]
let blanks=0,invented=0
const test=records.filter(r=>r.cohort.startsWith('blind'))
const before=score(test,'baseline'),after=score(test)
assert.equal(after.present,120)
const outcome=after.correct/after.present>.95?'Above 95%':'Target still open'
for(const [name,keys] of groups) {
  const pages=records.filter(r=>keys.includes(r.cohort)).sort((a,b)=>a.page-b.page)
  const from=score(pages,'baseline'),to=score(pages)
  blanks+=to.count-to.present
  invented+=to.invented
  const start=cases.length
  for(const r of pages) {
    let raster
    for(const [i,truth] of r.rows.entries()) {
      const matches=r.fields.filter(f=>Math.floor((f.box[1]+f.box[3]/2)*r.rows.length/r.height)===i)
      const old=matches.map(f=>f.baseline).filter(Boolean)
      const now=matches.map(f=>f.value).filter(Boolean)
      const correct=values=>truth?values.length===1 && values[0]===truth:!values.length
      if(correct(old) && correct(now))continue
      const status=correct(old)?'Regressed':correct(now)?'Fixed':'Unresolved'
      if(!raster) {
        const pdf=readFileSync('examples/recognition/'+r.file+'.pdf')
        assert.equal(digest(pdf),r.pdf)
        raster=await render(pdf,r.page)
        assert.equal(raster.sha256,r.png)
      }
      const h=r.height/r.rows.length
      const box=matches.length===1?matches[0].box:[0,h*i,r.width,h]
      const png=(await toImage(crop(raster,box)).png().toBuffer()).toString('base64')
      cases.push({name,key:keys[0],from:old.join(' '),to:now.join(' '),truth,status,file:r.file,page:r.page,row:i+1,
        raw:matches.map(f=>f.readings['TrOCR base']).join(' '),png})
    }
  }
  const count=status=>cases.slice(start).filter(c=>c.status===status).length
  summary.push('<tr><th>'+name+'</th><td>'+from.correct+' / '+from.present+'</td><td><b>'+to.correct+' / '+
    to.present+'</b></td><td>'+percent(to.recall)+'</td><td>'+count('Fixed')+'</td><td>'+count('Regressed')+
    '</td><td>'+percent(from.cer)+' → '+percent(to.cer)+'</td></tr>')
}
const common=readFileSync('scripts/recognition/cursive-report.html','utf8')
const style=common.slice(common.indexOf('<style>'),common.indexOf('</style>')+8)
const examples=common.slice(common.indexOf('<nav aria-label="Filter examples">'),common.indexOf('<section><h2>What changed'))
  .replace('<option>Protected</option>','').replace('>Previous<','>Scan 2<').replace('>New<','>Scan 3<')
const script=common.slice(common.indexOf('<script>'))
const template=readFileSync('scripts/recognition/stroke-report.html','utf8')
const fields={engine,style,examples,script,summary:summary.join(''),outcome,blanks,invented,
  before:percent(before.recall),after:percent(after.recall),correct:after.correct,previous:before.correct,
  edits:before.edits+' → '+after.edits,chars:after.chars,proposed:after.proposed,
  cases:JSON.stringify(cases).replaceAll('<','\\u003c')}
const html=template.replace('@@script@@',script).replace(/@@(\w+)@@/g,(_,key)=>fields[key])
writeFileSync(folder+'/index.html',html)
console.log('New holdout',before,after,folder+'/index.html')
