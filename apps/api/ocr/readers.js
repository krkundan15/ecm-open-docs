import ort from 'onnxruntime-node'
import sharp from 'sharp'
import T from 'tesseract.js'
import {parse} from 'yaml'
import {readFileSync} from 'node:fs'
import {directory,verifiedFile} from './model-files.js'
import {detect,digits,ink,lines,polygon,validBox} from './layout.js'
import {toImage,crop} from './render.js'
import {Problem,digest} from '../documents.js'
import {symbols,decoder,secondScale,englishVocabulary,candidates,rescore} from './cursive.js'
import {protectRecipient} from './recipient.js'
import {readStrokes} from './stroke-reader.js'
import {readLoops} from './loop-reader.js'

export const engine='ContentDesk scan 4'
const clean=s=>s.normalize('NFC').trim().replace(/\s+/gu,' ')
const sessions=new Map()
let tess,alphabet,vocab,english,indices
async function session(name) {
  if(!sessions.has(name)) sessions.set(name,await ort.InferenceSession.create(verifiedFile(name+'.onnx'),
    {executionProviders:['cpu'],intraOpNumThreads:3,interOpNumThreads:1}))
  return sessions.get(name)
}
export async function closeReaders() {
  await tess?.terminate()
  tess=undefined
  for(const s of sessions.values())await s.release()
  sessions.clear()
}
const tensor=(values,dims)=>new ort.Tensor('float32',values,dims)
function best(data,start,size) {
  let j=start
  for(let i=start+1;i<start+size;i++) if(data[i]>data[j])j=i
  return j-start
}
async function input(page,w,h,stride=w,detector=false) {
  const pixels=await toImage(page).resize(w,h,{fit:'fill',kernel:'cubic'}).greyscale().raw().toBuffer()
  const plane=stride*h,data=new Float32Array(3*plane)
  for(let c=0;c<3;c++) {
    const mean=detector?[.485,.456,.406][c]:.5, std=detector?[.229,.224,.225][c]:.5
    for(let y=0;y<h;y++)for(let x=0;x<w;x++)
      data[c*plane+y*stride+x]=(pixels[y*w+x]/255-mean)/std
  }
  return tensor(data,[1,3,h,stride])
}
async function printedRegions(page) {
  const {width,height}=page
  const ratio=Math.min(1.5,1280/Math.max(width,height))
  const side=n=>Math.max(32,32*Math.round(n*ratio/32))
  const net=await session('det')
  const out=(await net.run({x:await input(page,side(width),side(height),undefined,true)}))[net.outputNames[0]]
  return detect(out.data,out.dims[3],out.dims[2],width,height)
}
async function paddle(page,frames,scale=1) {
  alphabet??=['',...parse(readFileSync(verifiedFile('inference.yml'),'utf8')).PostProcess.character_dict,' ']
  const net=await session('inference')
  const width=Math.min(1536,Math.ceil(48*page.width/page.height*scale))
  const out=(await net.run({x:await input(page,width,48,Math.max(width,320))}))[net.outputNames[0]]
  const [,steps,classes]=out.dims
  if(classes!==alphabet.length)throw Error('Incompatible alphabet')
  if(frames)indices??=symbols.map(c=>alphabet.indexOf(c))
  let prev=-1,text=''
  for(let i=0;i<steps;i++) {
    const index=best(out.data,i*classes,classes)
    if(frames)frames.push(indices.map(k=>out.data[i*classes+k]))
    if(index && index!==prev)text+=alphabet[index]
    prev=index
  }
  return clean(text)
}
async function tesseract(page) {
  if(!tess) {
    verifiedFile('eng.traineddata')
    tess=await T.createWorker('eng',T.OEM.LSTM_ONLY,{langPath:directory,gzip:false,cacheMethod:'none'})
    await tess.setParameters({tessedit_pageseg_mode:T.PSM.SINGLE_LINE,user_defined_dpi:'300'})
  }
  const result=await tess.recognize(await toImage(page).png().toBuffer())
  return clean(result.data.text)
}

// Centre each stroke by its centre of mass on a 28 x 28 MNIST input.
async function classify({pixels,width,height}) {
  const net=await session('mnist')
  const scale=20/Math.max(width,height),w=Math.max(1,Math.round(width*scale)),h=Math.round(height*scale)
  const data=await sharp(pixels,{raw:{width,height,channels:1}}).resize(w,h,{fit:'fill'}).greyscale().raw().toBuffer()
  let sx=0,sy=0,mass=0
  for(let i=0;i<data.length;i++) {sx+=i%w*data[i]; sy+=Math.floor(i/w)*data[i]; mass+=data[i]}
  const x=Math.round(13.5-sx/mass),y=Math.round(13.5-sy/mass)
  const values=new Float32Array(784)
  for(let i=0;i<data.length;i++) {
    const u=x+i%w,v=y+Math.floor(i/w)
    if(u>=0 && u<28 && v>=0 && v<28)values[v*28+u]=data[i]/255
  }
  const out=(await net.run({[net.inputNames[0]]:tensor(values,[1,1,28,28])}))[net.outputNames[0]]
  return best(out.data,0,10)
}

// Invert the byte-level BPE mapping used by the pinned TrOCR base tokenizer.
function vocabulary() {
  const {model}=JSON.parse(readFileSync(verifiedFile('base.json'),'utf8'))
  const map=new Map(),tokens=[]
  let next=256
  for(let i=0;i<256;i++)map.set(String.fromCodePoint(i<33 || i>126 && i<161 || i===173 ? next++ : i),i)
  for(const [token,id] of Object.entries(model.vocab))tokens[id]=Array.from(token,c=>map.get(c))
  return tokens
}
async function cursive(page) {
  vocab??=vocabulary()
  const encoder=await session('base-encoder'),decoder=await session('base-decoder')
  const enc=await encoder.run({pixel_values:await input(page,384,384)})
  const ids=[2],bytes=[]
  for(let i=0;i<48;i++) {
    const input_ids=new ort.Tensor('int64',BigInt64Array.from(ids,BigInt),[1,ids.length])
    const {logits}=await decoder.run({input_ids,encoder_hidden_states:enc.last_hidden_state},['logits'])
    const size=logits.dims.at(-1),id=best(logits.data,logits.data.length-size,size)
    if(id===2)return clean(Buffer.from(bytes).toString('utf8'))
    if(id===3 || id===50264)return ''
    if(id>3)bytes.push(...vocab[id])
    ids.push(id)
  }
  return ''
}

async function readLine(page,mode) {
  if(ink(page).mask.indexOf(1)<0)return {value:'',readings:{}}
  const frames=mode==='cursive'?[]:undefined
  const pp=await paddle(page,frames)
  if(mode==='print')return {value:pp,readings:{'PP-OCRv6':pp,Tesseract:await tesseract(page)}}
  if(mode==='digits') {
    let cnn=''
    for(const digit of digits(page))cnn+=await classify(digit)
    const numeric=/^[0-9]{1,16}$/.test(pp)?pp:''
    return {value:numeric||cnn,readings:{'PP-OCRv6':pp,'MNIST CNN':cnn}}
  }
  const script=await cursive(page)
  const readings={'PP-OCRv6':pp,'TrOCR base':script}
  if(!english) {
    const list=(await import('wordlist-english')).default
    english={...englishVocabulary(list),sha256:digest(JSON.stringify(list))}
  }
  const choices=candidates(pp,script,english)
  const decoding={decoder,vocabulary:english.sha256,edits:[]}
  const finish=reading=>readLoops(page,readStrokes(page,reading,english),english)
  if(!choices.length)return finish({value:pp||script,readings,decoding})
  const wide=[]
  const alternate=await paddle(page,wide,secondScale)
  const {value,edits}=rescore(pp,choices,[frames,wide])
  const previous=protectRecipient({value,readings,decoding:{...decoding,edits,alternate,scale:secondScale}})
  return finish(previous)
}

export async function recognisePage(page,mode,region) {
  if(!['print','digits','cursive'].includes(mode) ||
    (region!==undefined && !validBox(region,page.width,page.height)))throw new Problem(400,'Invalid mode or region.')
  const boxes=region?[region]:mode==='print'?await printedRegions(page):lines(page)
  const limit=mode==='cursive'?12:60
  if(boxes.length>limit)throw new Problem(422,'Too many regions. Select one line to read.')
  const fields=[]
  let text=''
  for(const box of boxes) {
    const line=crop(page,box)
    const {value,readings,decoding}=await readLine(line,mode)
    const values=Object.values(readings)
    const agreement=!!value && values.length===2 && values.every(v=>v===value)
    const state=!value?'No reading':decoding?.withheld || decoding?.stroke?.edits.some(e=>e.name) ||
      decoding?.loop?.edits.some(e=>e.name)?'Check possible name':
      decoding?.loop?.edits.some(e=>e.letters.some(l=>/[ce]/.test(l.replacement)))?'Check c and e':
      decoding?.loop?'Check letter shapes':
      decoding?.stroke?'Check letter shapes':
      decoding?.edits.length?'Check suggested spelling':
      agreement?'Readers agree':'Check readings'
    const span=[text.length,text.length+value.length]
    text+=value+'\n'
    fields.push({box,polygon:polygon(box),cropHash:digest(line.gray),value,readings,state,span,agreement,
      ...(decoding && {decoding})})
  }
  return {engine,mode,region:region??null,fields,text}
}
