// New text and rendering seeds for the paired evaluation. Only the benchmark reads labels.
import {createRequire} from 'node:module'
import {writeFileSync} from 'node:fs'
import {scriptLine} from './strokes.js'
import {digest} from '../../apps/api/documents.js'
const require=createRequire(new URL('../../apps/api/ocr/package.json',import.meta.url))
const {createCanvas,Path2D}=require('@napi-rs/canvas')
const {PDFDocument}=require('pdf-lib')
const sharp=require('sharp')
const finalCheck=process.argv.includes('--final')
const holdout=process.argv.includes('--holdout')
const blind=process.argv.includes('--blind')
const groups=blind?[
  ['add my initials','confirm the cost','receipt required','cancel this claim','change the amount'],
  ['interest accrued','my credit limit','send by courier','weekly allowance','payment received'],
  ['accept the charge','check my details','open an account','withdraw my offer','balance owing'],
  ['keep receipts','new access card','firm has closed','cancel the cheque','process the refund'],
  ['monthly statement','letter received','correct my name','office relocation','contract renewed'],
  ['save my address','renew the cover','accept my request','credit received','return to sender'],
  ['recover my login','release on request','current account','reminder posted','please call today'],
  ['invoice enclosed','lodge the claim','issue a receipt','register a change','charge waived'],
  ['collect the card','move next week','please confirm fee','account locked','overdue payment'],
  ['early collection','update my policy','case under review','payment schedule','cancel the cover'],
  ['return my cheque','customer called','claim approved','collect the cash','mail a statement'],
  ['covered in full','notice of closure','policy is current','reject the offer','settle in advance'],
  ['send to celia','signed by martin','visitor at dallas','sent from kieran','call hugo'],
  ['letter for cedra','please notify ruth','post via anton','agent oliver','mail to gareth'],
  ['payee jason','from adrian','contact eric','message for alex','ask freya now'],
  ['dear beatrice','customer roger','call steven','direct to irisane','officer denis'],
  ['send to bruno','signed by silvia','visitor at boston','sent from clare','call finley'],
  ['letter for greta','please notify drew','post via nadia','agent alan','mail to vincent'],
  ['payee leonard','from cristian','contact simone','message for helen','ask raven now'],
  ['dear morgan','customer cassie','call rupert','direct to cody','officer franco'],
  ['send to maeve','signed by bevan','visitor at kent','sent from alice','call andre'],
  ['letter for ivan','please notify emma','post via brian','agent connor','mail to felicity'],
  ['payee casper','from edwin','contact vernon','message for erika','ask noah now'],
  ['dear daniel','customer grant','call bruce','direct to megan','officer carla']
]:holdout?[
  ['confirm my balance','restart payments','lost access code','please check again','order new forms'],
  ['urgent case review','cash received','verify the total','update contact','move the balance'],
  ['close the dispute','tax invoice due','release my deposit','amount reduced','card is blocked'],
  ['early settlement','collect the parcel','cover expires soon','pay by cheque','transfer cancelled'],
  ['set a new limit','confirm delivery','deposit enclosed','renew the permit','process the credit'],
  ['schedule a visit','final payment date','decline the offer','print two copies','resend the letter'],
  ['customer deceased','change of address','export records','lock my card','clear the invoice'],
  ['review all fees','correct the entry','claim accepted','balance carried','no payment due'],
  ['cheque returned','accept the terms','close this file','credit approved','request received'],
  ['verify my identity','send the receipt','claim rejected','new contact number','missing document'],
  ['amend the notice','cash on delivery','increase the cover','phone after six','activate my card'],
  ['cancel my booking','pay tax monthly','record a complaint','check account fees','branch transfer'],
  ['send to corin','signed by trevor','visitor at milton','sent from caelan','call violet'],
  ['letter for darcy','please notify erin','post via cedric','agent roland','mail to devin'],
  ['payee nolan','from melvin','contact clive','message for brice','ask ronan now'],
  ['dear lauren','customer tanner','call enric','direct to carson','officer neil'],
  ['send to robin','signed by claire','visitor at duncan','sent from rory','call esther'],
  ['letter for varun','please notify ann','post via cameron','agent celine','mail to calvin'],
  ['payee marvin','from carol','contact renata','message for colin','ask elise now'],
  ['dear sylvia','customer reece','call orson','direct to marcus','officer cyrus'],
  ['send to tricia','signed by harvey','visitor at aston','sent from norman','call devon'],
  ['letter for lucas','please notify iris','post via darren','agent romeo','mail to conrad'],
  ['payee gloria','from simon','contact victor','message for diane','ask rosie now'],
  ['dear terence','customer avery','call evelyn','direct to leon','officer noel']
]:finalCheck?[
  ['unlock the locker','deliver before noon','office is moving','renew my licence','secure the records'],
  ['debit next week','show my charges','return all copies','pay on arrival','account closure'],
  ['cross the line','monthly income','fee is overdue','scan this page','keep a duplicate'],
  ['resolve this case','insurance policy','clear the arrears','authorise a loan','report attached'],
  ['send to keldon','signed by brook','visitor at denver','sent from perlin','call carven'],
  ['letter for rylan','please notify tess','post via soren','agent birch','mail to riven'],
  ['payee merin','from carsten','contact orlen','message for carly','ask darwen now'],
  ['dear sander','customer trent','call norvin','direct to arlen','officer maris']
]:[
  ['close my account','new postal address','account is dormant','change my details','hold until friday'],
  ['waive the fee','send a copy','issue my card','call after lunch','mail the cheque'],
  ['replace old card','authorise access','annual charge','open a new case','funds are cleared'],
  ['recover lost files','reconcile records','please send cash','process my claim','balance is correct'],
  ['waiting for advice','signed by owner','statement is due','transfer to savings','urgent bank draft'],
  ['reverse the charge','receipt attached','claim is pending','collect in person','service centre'],
  ['mail was returned','address confirmed','joint savings','release the funds','paid last week'],
  ['send new contract','last instalment','due next month','read all clauses','no further action'],
  ['payment is late','post my receipt','choose a date','the case is closed','retain original'],
  ['remove the hold','details enclosed','new policy issued','copy is certified','fees in advance'],
  ['authorised agent','please call back','leave a message','client declined','missing signature'],
  ['limit exceeded','mark as complete','debit from savings','branch is closed','second reminder'],
  // Unusual tokens, invented names and valid near-neighbours are scored separately.
  ['file at zentora','signed by ferva','my zevrix code','the cheek mark','letter to marlen'],
  ['the coast is clear','route via vellin','the cost is low','copy for temlin','the teal box'],
  ['ref nordexa','call renvic now','we will meet','mark as void','the seal is red'],
  ['mail to davren','the price fell','send to calder','use the old form','the file is safe']
]
const pdf=await PDFDocument.create()
pdf.setCreationDate(new Date('2026-12-16T00:00:00Z'))
pdf.setModificationDate(new Date('2026-12-16T00:00:00Z'))
const pages=[]
let seed=blind?82190425:holdout?73091531:finalCheck?901724:4281937
const rng=()=>((seed=(Math.imul(1664525,seed)+1013904223)>>>0)/2**32)
for(const [index,labels] of groups.entries()) {
  const width=1000,height=840
  const canvas=createCanvas(width,height),ctx=canvas.getContext('2d')
  ctx.fillStyle='white'
  ctx.fillRect(0,0,width,height)
  const rows=labels.slice()
  rows.splice((index+1)%6,0,'')
  const variant=['clean','faded','angled','narrow'][index%4]
  for(const [j,label] of rows.entries()) {
    if(!label)continue
    ctx.save()
    ctx.translate(48+rng()*88,140*j+83)
    ctx.rotate((rng()-.5)*(variant==='angled'?.069:.022))
    ctx.transform(variant==='narrow'?.84:1,0,rng()*.26-.13,.96+rng()*.1,0,0)
    scriptLine(ctx,Path2D,label,rng)
    ctx.restore()
  }
  let scan=sharp(canvas.toBuffer('image/png')).greyscale()
  if(variant==='faded')scan=scan.blur(1.4).linear(.58,91)
  const jpeg=await scan.jpeg({quality:variant==='clean'?96:80}).toBuffer()
  const page=pdf.addPage([width/2.5,height/2.5])
  page.drawImage(await pdf.embedJpg(jpeg),{x:0,y:0,width:page.getWidth(),height:page.getHeight()})
  const cohort=blind?(index<12?'blindBusiness':'blindNames'):holdout?(index<12?'business':'recipients'):
    finalCheck?(index<4?'final':'names'):(index<12?'fresh':'controls')
  pages.push({page:index+1,variant,cohort,rows})
}
const bytes=await pdf.save()
const filename='examples/recognition/'+(blind?'cursive-blind':holdout?'cursive-holdout':finalCheck?'cursive-final':'cursive-validation')
writeFileSync(filename+'.pdf',bytes)
writeFileSync(filename+'.json',JSON.stringify({sha256:digest(bytes),pages},null,2)+'\n')
