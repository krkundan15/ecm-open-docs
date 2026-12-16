import assert from 'node:assert/strict'
import {readFileSync,writeFileSync,mkdirSync} from 'node:fs'
import {createRequire} from 'node:module'
import {digest} from '../../apps/api/documents.js'
import {modelSet} from '../../apps/api/ocr/model-files.js'
import {localReader} from '../../apps/api/ocr/client.js'
import {loopHash,readLoops} from '../../apps/api/ocr/loop-reader.js'
import {englishVocabulary} from '../../apps/api/ocr/cursive.js'
import {render,crop} from '../../apps/api/ocr/render.js'
import {score} from './score.js'

const path='examples/recognition/cursive-transfer'
const bytes=readFileSync(path+'.pdf'),manifest=JSON.parse(readFileSync(path+'.json'))
const out='.local/recognition/hands/'
mkdirSync(out,{recursive:true})
const engine='ContentDesk scan 4'
const previous=JSON.parse(readFileSync('docs/native-recognition/strokes/paired.json')).records
const development=JSON.parse(readFileSync('docs/native-recognition/hands/development.json')).records
const first=JSON.parse(readFileSync('docs/native-recognition/hands/first-test.json')).records
const old=new Set(previous.flatMap(r=>r.rows.flatMap(t=>[t,t.split(' ').at(-1)])))
for(const r of [...development,...first])for(const text of r.rows)old.add(text.toLowerCase())
const test=manifest.pages.flatMap(p=>p.rows.filter(Boolean)).map(t=>t.toLowerCase())
assert.equal(new Set(test).size,160)
assert.ok(test.every(t=>!old.has(t)))
assert.equal(digest(bytes),manifest.sha256)
assert.equal(manifest.sha256,'6ae5e434e33a9992de2a0da057bb2911b3456e87edba748e56b37daa58b390c9')
const files=['readers.js','loop-reader.js','loops.js','stroke-reader.js','pen.js','cursive.js','recipient.js']
const code=()=>Object.fromEntries(files.map(f=>[f,digest(readFileSync('apps/api/ocr/'+f,'utf8').replaceAll('\r\n','\n'))]))
const build={modelSet,loopHash,code:code()}

// The only worker inputs are file bytes, page number and mode. Ground truth
// and style are attached to the results afterwards by the evaluator.
async function lane(id) {
  const reader=localReader(),records=[]
  try {
    for(const meta of manifest.pages.filter(p=>p.page%2===id)) {
      const {image,result}=await reader.read({bytes,page:meta.page,mode:'cursive'})
      assert.equal(result.engine,engine)
      assert.equal(result.modelSet,modelSet)
      assert.equal(image.sha256,digest(Buffer.from(image.data,'base64')))
      const fields=result.fields.map(({box,cropHash,readings,value,decoding,state})=>{
        assert.equal(decoding.loopProfile,loopHash)
        return {box,cropHash,readings,value,decoding,state,baseline:decoding.loop?.before??value}
      })
      const r={...meta,pdf:manifest.sha256,png:image.sha256,width:image.width,height:image.height,fields}
      records.push(r)
      console.log(meta.page,meta.style,meta.kind,score([r],'baseline').correct,'->',score([r]).correct)
    }
  }finally{reader.close()}
  return records
}

// Replay only the new decision on the older verified pixels and Scan 3 output.
async function replay() {
  const require=createRequire(new URL('../../apps/api/ocr/package.json',import.meta.url))
  const list=require('wordlist-english'),en=englishVocabulary(list)
  const vocabulary=digest(JSON.stringify(list)),records=[]
  for(const r of [...previous,...development.map(p=>({...p,file:'cursive-styles',cohort:'development'})),
    ...first.map(p=>({...p,file:'cursive-writers',cohort:'first'}))]) {
    const source=readFileSync('examples/recognition/'+r.file+'.pdf')
    assert.equal(digest(source),r.pdf)
    const image=await render(source,r.page)
    assert.equal(image.sha256,r.png)
    const fields=r.fields.map(f=>{
      assert.equal(f.decoding.vocabulary,vocabulary)
      const baseline=['development','first'].includes(r.cohort)?f.baseline:f.value
      const {loop,...stage}=f.decoding
      const {value,decoding}=readLoops(crop(image,f.box),{value:baseline,decoding:stage,readings:f.readings},en)
      return {box:f.box,baseline,value,loop:decoding.loop}
    })
    records.push({file:r.file,page:r.page,cohort:r.cohort,png:r.png,rows:r.rows,height:r.height,width:r.width,fields})
  }
  return records
}
const records=(await Promise.all([lane(0),lane(1)])).flat().sort((a,b)=>a.page-b.page)
assert.equal(new Set(records.map(r=>r.png)).size,32)
const historical=await replay()
assert.deepEqual(build.code,code())
writeFileSync(out+'paired.json',JSON.stringify({engine,build,records,historical},null,2)+'\n')
console.log(score(records,'baseline'),score(records))
