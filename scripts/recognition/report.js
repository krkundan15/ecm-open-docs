// Generate a portable review of the measured runs with the source pixels for every miss.
import {readFileSync,writeFileSync} from 'node:fs'
import {digest} from '../../apps/api/documents.js'
import {render,toImage,crop} from '../../apps/api/ocr/render.js'
import {modelSet} from '../../apps/api/ocr/model-files.js'
import {score,summarise} from './score.js'
const output=process.argv.includes('--archive')?'docs/native-recognition':'.local/recognition'
const groups={print:'Printed text',digits:'Handwritten numbers',cursive:'Cursive writing'}
const esc=s=>String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;')
const pct=p=>p===null?'—':(100*p).toFixed(2)+'%'
function interval(c,n) {
  if(!n)return '—'
  const z=1.96,p=c/n,a=p+z*z/(2*n),b=z*Math.sqrt((p*(1-p)+z*z/(4*n))/n),d=1+z*z/n
  return pct((a-b)/d)+' – '+pct((a+b)/d)
}
const data=['benchmark','stress'].flatMap(name=>{
  const run=JSON.parse(readFileSync(output+'/'+name+'.json'))
  if(run.modelSet!==modelSet || run.pilot)throw Error('Wrong run')
  return run.records.map(r=>({...r,file:r.mode+(name==='stress'?'-stress':'')}))
})
if(data.length!==72 || new Set(data.map(r=>r.png)).size!==72)throw Error('Incomplete replay')
const table=(heads,rows)=>'<div class="scroll"><table><thead><tr>'+heads.map(h=>'<th>'+esc(h)+'</th>').join('')+
  '</tr></thead><tbody>'+rows.map(row=>'<tr>'+row.map(c=>'<td>'+esc(c)+'</td>').join('')+'</tr>').join('')+'</tbody></table></div>'
const cards=[],summary=[],comparisons=[],families=[],errors=[]
for(const [mode,title] of Object.entries(groups)) {
  const subset=data.filter(r=>r.mode===mode)
  const s=score(subset)
  cards.push('<article><h2>'+title+'</h2><strong>'+pct(s.precision)+'</strong><p>'+s.correct+' exact / '+s.proposed+
    ' suggestions</p><progress max="1" value="'+s.recall+'" aria-label="Recall"></progress><p>Recall '+pct(s.recall)+
    ' · '+s.missed+' withheld or missed</p></article>')
  summary.push([title,interval(s.correct,s.proposed),s.exact+' / '+s.count,pct(s.exact/s.count),s.invented,pct(s.cer)])
  for(const [name,o] of Object.entries(summarise(subset)))comparisons.push([title,name==='agreement'?'Agreement only':
    name==='proposed'?'ContentDesk':name,o.correct+' / '+o.proposed,pct(o.precision),pct(o.recall)])
  for(const variant of new Set(subset.map(r=>r.variant))) {
    const o=score(subset.filter(r=>r.variant===variant))
    families.push([title,variant,o.correct+' / '+o.present,pct(o.precision),pct(o.recall)])
  }
  for(const r of subset) {
    const path='../../examples/recognition/'+r.file+'.pdf'
    const pdf=readFileSync('examples/recognition/'+r.file+'.pdf')
    if(digest(pdf)!==r.pdf)throw Error('Unexpected original')
    let image
    const columns=r.columns??1
    for(const [i,truth] of r.rows.entries()) {
      const row=Math.floor(i/columns),col=i%columns
      const fields=r.fields.filter(({box:[x,y,w,h]})=>
        Math.floor((y+h/2)*r.rows.length/(columns*r.height))===row &&
        Math.floor((x+w/2)*columns/(r.width??960))===col)
      const values=fields.map(f=>f.value).filter(Boolean)
      if(!truth?!values.length:values.length===1 && values[0]===truth)continue
      image??=await render(pdf,r.page)
      if(image.sha256!==r.png)throw Error('Wrong rendition')
      const box=fields.length===1?fields[0].box:[col*960/columns,row*120,960/columns,120]
      const png=await toImage(crop(image,box)).png().toBuffer()
      const readings=fields.flatMap(f=>Object.entries(f.readings)).map(([k,v])=>esc(k)+' · '+esc(v||'No reading')).join('<br>')
      errors.push('<article data-mode="'+mode+'"><a href="'+path+'#page='+r.page+'">'+title+' · Page '+r.page+
        ' / row '+(row+1)+'</a><img alt="Synthetic field" src="data:image/png;base64,'+png.toString('base64')+
        '"><p>Expected <b>'+esc(truth||'Blank')+'</b></p><p>Suggested <b class="miss">'+esc(values.join(' / ')||'Withheld')+
        '</b></p><small>'+readings+'</small></article>')
    }
  }
}
const template=readFileSync('scripts/recognition/report.html','utf8')
const joined=score(data.filter(r=>r.variant==='joined pen'))
const fonts=score(data.filter(r=>r.mode==='cursive' && r.variant!=='joined pen'))
const parts={cards:cards.join(''),examples:errors.join(''),count:errors.length,
  joined:joined.correct+' of '+joined.present,fonts:fonts.correct+' of '+fonts.present,
  summary:table(['Class','Precision · 95% Wilson','Exact incl. blanks','Exact rate','Invented','Character error'],summary),
  families:table(['Class','Style','Correct / present','Precision','Recall'],families),
  readers:table(['Class','Reader','Correct / suggested','Precision','Recall'],comparisons)}
writeFileSync(output+'/index.html',template.replace(/@@(\w+)@@/g,(_,part)=>parts[part]))
console.log('Created',output+'/index.html')
