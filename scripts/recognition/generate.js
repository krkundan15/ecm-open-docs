// Rebuild only when preparing a new benchmark. Frozen PDFs make replay font-independent.
import { createRequire } from 'node:module'
import { writeFileSync,mkdirSync } from 'node:fs'
import { digest } from '../../apps/api/documents.js'
import { scriptLine,numberLine } from './strokes.js'
const stress=process.argv.includes('--stress')
const require=createRequire(new URL('../../apps/api/ocr/package.json',import.meta.url))
const {createCanvas,GlobalFonts,Path2D}=require('@napi-rs/canvas')
const {PDFDocument}=require('pdf-lib')
const sharp=require('sharp')
const folder='examples/recognition'
mkdirSync(folder,{recursive:true})
const paths=[
 'M18 2 C4 -3 -5 38 8 40 C25 45 34 0 16 2',
 'M5 13 L18 1 L13 40',
 'M1 11 Q14 -7 23 6 Q30 14 0 39 L25 39',
 'M1 5 Q34 -6 10 20 C36 14 22 50 0 36',
 'M12 1 L0 26 L27 26 M21 6 L17 40',
 'M26 2 L6 2 L3 18 C30 9 28 44 1 39',
 'M22 0 C4 10 -10 42 11 40 C29 37 27 9 3 25',
 'M0 3 L28 2 Q16 16 8 41',
 'M14 20 C-6 8 14 -6 23 5 C33 21 -4 19 3 35 C11 49 38 31 14 20',
 'M24 9 C20 -6 0 0 1 17 C4 29 22 21 24 7 Q23 27 7 41'
].map(d=>new Path2D(d))
function pen(ctx,text,x,y,rng,boxed) {
  for(const char of text) {
    if(boxed) {ctx.strokeStyle='#999';ctx.lineWidth=1.5;ctx.strokeRect(x-11,y-54,54,65)}
    ctx.save()
    ctx.translate(x+rng()*4,y-44+rng()*4)
    ctx.transform(.82+.28*rng(),rng()*.19-.1,rng()*.22-.14,.91+rng()*.16,0,0)
    ctx.lineCap='round';ctx.lineJoin='round';ctx.lineWidth=2.4+3*rng()
    ctx.strokeStyle='#193660'
    ctx.stroke(paths[char])
    ctx.restore()
    x+=boxed?54:42
  }
}
const print=['Arial','Cambria','Calibri','Georgia']
const script=['Segoe Script','Brush Script MT','Lucida Handwriting','Freestyle Script']
const words=['please confirm','credit the','review the','check the','hold the','return the','send the','approve the','update the','cancel the','extend the','verify the']
const nouns=['payment','balance','amount','refund','request','notice','order','deposit','transfer','invoice','renewal']
const pad=(n,k)=>String(n).padStart(k,'0')
function printed(i,num) {
  return [
    (10+i)+' calendar days before renewal',
    'AUD '+(100+i)+'.'+pad(num%100,2)+' including tax',
    'Reference CD-'+pad(num,6),
    'Valid until '+(i%27+1)+' June 2028',
    'Fee payable within '+(i+2)+' business days',
    'Balance due $'+(i+1)+','+pad(num%1000,3)+'.00'
  ][i%6]
}
for(const mode of ['print','digits','cursive']) {
  const pdf=await PDFDocument.create()
  pdf.setCreationDate(new Date('2026-12-16T00:00:00Z'))
  pdf.setModificationDate(new Date('2026-12-16T00:00:00Z'))
  const pages=[]
  let seed=stress?5772:451
  const rng=()=>((seed=(Math.imul(1664525,seed)+1013904223)>>>0)/2**32)
  for(let p=0;p<(stress?8:20);p++) {
    const width=960,height=720
    const canvas=createCanvas(width,height),ctx=canvas.getContext('2d')
    ctx.fillStyle='white'; ctx.fillRect(0,0,width,height)
    const rows=[]
    const style=p%4
    const variant=stress?(mode==='print'?'table':mode==='digits'?'free pen':p<4?'joined pen':['Pristina','Mistral','French Script MT','Rage Italic'][style]):
      mode==='print'?print[style]:mode==='cursive'?script[style]:['pen','boxed pen','Ink Free','Bradley Hand ITC'][style]
    if(!variant.includes('pen') && variant!=='table' && !GlobalFonts.has(variant))throw Error('Missing font '+variant)
    const quality=stress?(p%2?'faded':'tilted'):Math.floor(p/4)%2?'soft':'clean'
    const columns=variant==='table'?2:1
    if(columns===2) {
      ctx.strokeStyle='#666';ctx.lineWidth=2
      for(let j=0;j<6;j++)for(let k=0;k<2;k++)ctx.strokeRect(6+474*k,10+118*j,474,118)
    }
    const blank=(p*5+3)%6
    for(let row=0;row<6;row++) {
      if(row===blank) {rows.push(...Array(columns).fill(''));continue}
      const i=5*p+row-(row>blank?1:0)
      const num=(257*i*i+913*i+83)%100000
      const text=stress?(mode==='digits'?pad((num*27+37)%1000000,6):
        mode==='print'?'Charge '+pad(i,3)+' (incl. GST)':words[(i+7)%12]+' '+nouns[(i+2)%11]):
        mode==='digits'?pad(num,5):mode==='print'?printed(i,num):
        words[i%words.length]+' '+nouns[i%nouns.length]
      const x=38+Math.floor(rng()*95),y=120*row+77
      rows.push(text)
      if(stress) {
        ctx.save()
        ctx.translate(columns===2?28:x,y)
        ctx.rotate((rng()-.5)*.065)
        ctx.fillStyle='#13263d'
        if(columns===2) {
          const price='AUD '+pad(num,5)+'.'+pad((i*13)%100,2)
          rows.push(price)
          ctx.font='29px "'+print[style]+'"'
          ctx.fillText(text,0,0)
          ctx.fillText(price,500,0)
        }else if(mode==='digits')numberLine(ctx,Path2D,text,rng)
        else if(variant==='joined pen')scriptLine(ctx,Path2D,text,rng)
        else {
          ctx.font='58px "'+variant+'"'
          ctx.fillText(text,0,0,740)
        }
        ctx.restore()
        continue
      }
      if(mode==='digits' && style<2) {pen(ctx,text,x,y,rng,style===1);continue}
      ctx.save()
      ctx.translate(x,y)
      ctx.rotate((rng()-.5)*(quality==='clean'?.01:.032))
      ctx.font=(mode==='print'?32+Math.floor(6*rng()):mode==='digits'?62:50+Math.floor(8*rng()))+'px "'+variant+'"'
      ctx.fillStyle=mode==='print'?'#172833':'#102856'
      if(mode==='digits')for(const char of text){ctx.fillText(char,0,0);ctx.translate(53,0)}
      else ctx.fillText(text,0,0,770)
      ctx.restore()
    }
    let image=sharp(canvas.toBuffer('image/png')).greyscale()
    if(quality==='soft')image=image.blur(1.25).linear(.66,57)
    if(quality==='faded')image=image.blur(1.55).linear(.52,105)
    const jpg=await image.jpeg({quality:quality==='soft'?58:94}).toBuffer()
    const sheet=pdf.addPage([width/2.5,height/2.5])
    sheet.drawImage(await pdf.embedJpg(jpg),{x:0,y:0,width:sheet.getWidth(),height:sheet.getHeight()})
    pages.push({page:p+1,variant,quality,rows,...(stress && {columns})})
  }
  const bytes=await pdf.save()
  const name=folder+'/'+mode+(stress?'-stress':'')
  writeFileSync(name+'.pdf',bytes)
  writeFileSync(name+'.json',JSON.stringify({sha256:digest(bytes),pages},null,2)+'\n')
}
