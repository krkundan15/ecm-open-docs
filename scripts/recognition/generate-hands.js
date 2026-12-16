import {createRequire} from 'node:module'
import {writeFileSync,readFileSync} from 'node:fs'
import assert from 'node:assert/strict'
import {styles,writeLine,transferStyles,isFont} from './hands.js'
import * as fresh from './new-labels.js'
import * as transfer from './transfer-labels.js'
import {digest} from '../../apps/api/documents.js'

const require=createRequire(new URL('../../apps/api/ocr/package.json',import.meta.url))
const {createCanvas,Path2D,GlobalFonts}=require('@napi-rs/canvas')
const {PDFDocument}=require('pdf-lib')
const sharp=require('sharp')
// Each block has one item per style. Rotate within blocks to spread difficult
// words and e-only controls across hands. Names are synthetic labels.
const phrases=[
 'reconcile my fees','check each item','deduct the cost','cancel direct debit','reject the notice','invoice received',
 'secure my credit','release the cheque','accept this offer','please check dates','record the credit','balance checked',
 'fee waived','renew my lease','enter new details','verify the fee','please send forms','issue my letter',
 'access denied','accept payment','account amended','accrued charges','accept the policy','account details',
 'update my address','the terms expired','payment released','extend my limit','review the file','new expiry date',
 'check collection','request a copy','collect in branch','receipt copy','process my refund','credit balance',
 'change the code','office expenses','balance confirmed','licence cancelled','cycle complete','case reference',
 'next review date','refund issued','new mailing list','order renewed','settlement due','funds returned',
 'accept my cheque','access confirmed','change my account','correct the code','process a claim','check receipt',
 'record the debit','cancel the card','new beneficiary','check the charge','contact by mail','send the licence',
 'agree to renew','delete the entry','hold this payment','return the form','signed agreement','monthly fee due',
 'cash collected','account verified','credit adjustment','change the limit','annual service','service cancelled',
 'receive a refund','office address','certified copy','transfer complete','second notice','collect my cheque',
 'charge reduced','direct credit','insurance renewal','late cancellation','receipt number','centre closed',
 'send me details','fee estimate','payment agreed','remove my details','overdue rent','reserve funds'
]
const names=[
 'cecil lane','carolyn reed','celine ross','marcel fox','cora bell','chester ray',
 'helen green','peter mills','janet dale','george king','ellie woods','renee hill',
 'lucy carter','tracy west','erica stone','brice mason','lacey grant','grace foster',
 'marco price','chloe tate','francis page','derek clark','carla kent','curtis reed',
 'elsie park','fred evans','vera hunt','jane blair','roger dean','seth wells',
 'rebecca','clarence','nicole','cecilia','beauclaire','bianca',
 'elena cole','alex mercer','louis cook','wendy chase','miles crane','sophie cross',
 'victor bell','castor hale','candice snow','claude morris','alice hart','connor finch',
 'edward lee','eva shaw','eileen ford','neil hart','leah wade','emma hope',
 'lucille gray','felice nash','felix rice','clara stone','chase perry','marcia dean',
 'cedar brooks','celia tanner','vincent lee','clive hall','cameron lane','carrie long',
 'elaine','genevieve','estelle','denise','terry','stephen',
 'tessa crane','iris beck','eve cooper','erin craig','alan prince','zoe case',
 'cynthia wood','eric moon','casey kent','callum ward','celeste ray','rachel north',
 'keith warren','jamie snow','henry jones','leslie young','janine lake','laura webber'
]
const past=JSON.parse(readFileSync('docs/native-recognition/strokes/paired.json')).records
const prior=new Set(past.flatMap(r=>r.rows.flatMap(t=>[t,t.split(' ').at(-1)])))
const extra=process.argv.includes('--transfer')
const final=extra||process.argv.includes('--final')
const roster=extra?transferStyles:final?[...styles,'Loose slant','Edwardian Script ITC']:styles
if(extra)for(const p of JSON.parse(readFileSync('examples/recognition/cursive-writers.json')).pages)
  for(const line of p.rows)prior.add(line.toLowerCase())
if(final)for(const p of JSON.parse(readFileSync('examples/recognition/cursive-styles.json')).pages)
  for(const line of p.rows)prior.add(line.toLowerCase())
const pdf=await PDFDocument.create(),pages=[],used=new Set()
pdf.setCreationDate(new Date('2026-12-16T00:00:00Z'))
pdf.setModificationDate(new Date('2026-12-16T00:00:00Z'))
let seed=extra?88475291:final?194742859:33028067
const rng=()=>((seed=(Math.imul(1664525,seed)+1013904223)>>>0)/2**32)
for(const [s,style] of roster.entries()) {
  const font=isFont(style)
  if(font)assert.ok(GlobalFonts.has(style))
  const labelsByKind=extra?transfer:final?fresh:{phrases,names}
  for(const kind of ['phrases','names'])for(let part=0;part<(extra?2:3);part++) {
    const labels=labelsByKind[kind]
    const number=pages.length+1
    const rows=Array.from({length:5},(_,j)=>{
      const i=part*5+j,text=labels[i*roster.length+((s+i)%roster.length)]
      assert.ok(text && !used.has(text) && !prior.has(text),text)
      used.add(text)
      return font && kind==='names'?text.replace(/\b[a-z]/g,c=>c.toUpperCase()):text
    })
    rows.splice(number%6,0,'')
    const width=1000,height=900
    const canvas=createCanvas(width,height),ctx=canvas.getContext('2d')
    ctx.fillStyle='white'
    ctx.fillRect(0,0,width,height)
    for(const [j,label] of rows.entries())if(label) {
      ctx.save()
      ctx.translate(55+70*rng(),150*j+95)
      ctx.rotate((rng()-.5)*(part===2?.05:.018))
      ctx.transform(.94+.1*rng(),0,.1*(rng()-.5),.96+.08*rng(),0,0)
      writeLine(ctx,Path2D,style,label,rng)
      ctx.restore()
    }
    let scan=sharp(canvas.toBuffer('image/png')).greyscale()
    if(part===1)scan=scan.blur(1.1).linear(.66,78)
    const jpeg=await scan.jpeg({quality:part===0?94:81}).toBuffer()
    const page=pdf.addPage([400,360])
    page.drawImage(await pdf.embedJpg(jpeg),{x:0,y:0,width:400,height:360})
    pages.push({page:number,style,family:font?'font':s===0?'control':'redrawn',kind,variant:['clean','faded','tilted'][part],rows})
  }
}
assert.equal(used.size,roster.length*(extra?20:30))
const bytes=await pdf.save()
const path='examples/recognition/'+(extra?'cursive-transfer':final?'cursive-writers':'cursive-styles')
writeFileSync(path+'.pdf',bytes)
writeFileSync(path+'.json',JSON.stringify({sha256:digest(bytes),pages},null,2)+'\n')
console.log(used.size,pages.length,digest(bytes))
