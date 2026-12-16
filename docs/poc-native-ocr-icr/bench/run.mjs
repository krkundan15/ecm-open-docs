// Offline, opt-in crop experiment for fixed synthetic fixtures. No model downloads or API.
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { score } from './score.mjs'
import { looksEmpty } from './guard.mjs'

const directory = fileURLToPath(new URL('../../../.local/recognition-trial/',import.meta.url))
const load = name => JSON.parse(readFileSync(new URL(name,import.meta.url),'utf8'))
const sha256 = data => createHash('sha256').update(data).digest('hex')
const sets = { first:load('crops.json'), second:load('second.json') }
const crops = Object.values(sets).flat()
const models = load('models.json')
for (const {file,sha256:expected} of models)
  assert.equal(sha256(readFileSync(join(directory,file))), expected, 'Check model file ' + file)

const require = createRequire(join(directory,'package.json'))
const ort = require('onnxruntime-node')
const T = require('tesseract.js')
const sharp = require('sharp')
const yaml = require('yaml')
const config = yaml.parse(readFileSync(join(directory,'inference.yml'),'utf8'))
const dict = ['', ...config.PostProcess.character_dict,' ']
const tokenizer = require('./tokenizer.json')
const vocabulary = tokenizer.model.vocab.map(([token]) => token)
for (const t of tokenizer.added_tokens) vocabulary[t.id] = t.content
const session = file => ort.InferenceSession.create(join(directory,file),{
  executionProviders:['cpu'], intraOpNumThreads:3, interOpNumThreads:1
})
const pp = await session('inference.onnx')
const encoder = await session('encoder_model_quantized.onnx')
const decoder = await session('decoder_model_quantized.onnx')
const worker = await T.createWorker('eng',T.OEM.LSTM_ONLY,{
  langPath: directory, gzip:false, cacheMethod:'none'
})
function argmax(data,start,n) {
  let pos = start
  for (let i=start+1;i<start+n;i++) if (data[i] > data[pos]) pos=i
  return pos-start
}

// All crops are grayscale. Replicating one channel gives the same RGB and BGR values.
async function tensor(png, width, height, stride=width) {
  const image = await sharp(png).resize(width,height,{fit:'fill',kernel:'cubic'}).greyscale().raw().toBuffer()
  const plane = stride*height
  const x = new Float32Array(3*plane)
  for (let row=0;row<height;row++) for (let col=0;col<width;col++) {
    const k=row*stride+col
    x[k]=x[k+plane]=x[k+2*plane]=image[row*width+col]/127.5 - 1
  }
  return new ort.Tensor('float32',x,[1,3,height,stride])
}

async function paddle(png) {
  const meta = await sharp(png).metadata()
  const w = Math.ceil(48*meta.width/meta.height)
  const x = await tensor(png,w,48,Math.max(w,320))
  const out = (await pp.run({x}))[pp.outputNames[0]]
  const [,steps,classes] = out.dims
  assert.equal(classes,dict.length)
  let prior = -1, text = ''
  for (let i=0;i<steps;i++) {
    const index = argmax(out.data,i*classes,classes)
    if (index && index !== prior) text += dict[index]
    prior=index
  }
  return text
}

async function trocr(png) {
  const input = await tensor(png,384,384)
  const encoded = await encoder.run({pixel_values:input})
  const ids=[2]
  for (let n=0;n<64;n++) {
    const tokens = new ort.Tensor('int64',BigInt64Array.from(ids,BigInt),[1,ids.length])
    const {logits} = await decoder.run({input_ids:tokens,encoder_hidden_states:encoded.last_hidden_state})
    const size = logits.dims.at(-1)
    const next = argmax(logits.data,logits.data.length-size,size)
    if (next === 2) return ids.slice(1).filter(id=>id!==0 && id!==1).map(id=>vocabulary[id]).join('').replaceAll('▁',' ')
    ids.push(next)
  }
  return null // no end token, counted as a failure even for absent truth
}

const predictions = []
try {
  await worker.setParameters({tessedit_pageseg_mode:T.PSM.SINGLE_LINE,user_defined_dpi:'300'})
  for (const {id,png,sha256:expected} of crops) {
    const bytes=Buffer.from(png,'base64')
    assert.equal(sha256(bytes),expected)
    const tess = (await worker.recognize(bytes)).data.text
    const {data,info} = await sharp(bytes).greyscale().raw().toBuffer({resolveWithObject:true})
    const empty = looksEmpty(data,info.width,info.height)
    const row={id,sha256:expected,tess,empty,paddle:await paddle(bytes),trocr:await trocr(bytes)}
    predictions.push(row)
    console.error('Read',id)
  }
  const scores={}
  for (const [set,labels] of Object.entries(sets)) {
    const ids=new Set(labels.map(r=>r.id))
    scores[set]=score(labels,predictions.filter(r=>ids.has(r.id)))
  }
  console.log(JSON.stringify({predictions,scores},null,2))
} finally {
  await worker.terminate()
  for (const s of [pp,encoder,decoder]) await s.release()
}
