// Paired evaluation. The previous value is the actual spelling stage before
// stroke analysis on the very same crop. Never pass a transcript to a reader.
import assert from 'node:assert/strict'
import {readFileSync,writeFileSync,mkdirSync} from 'node:fs'
import {createRequire} from 'node:module'
import {localReader} from '../../apps/api/ocr/client.js'
import {digest} from '../../apps/api/documents.js'
import {modelSet} from '../../apps/api/ocr/model-files.js'
import {profileHash,readStrokes} from '../../apps/api/ocr/stroke-reader.js'
import {englishVocabulary} from '../../apps/api/ocr/cursive.js'
import {render,crop} from '../../apps/api/ocr/render.js'
import {score} from './score.js'

const load=file=>JSON.parse(readFileSync(file,'utf8'))
const evidence='docs/native-recognition/',out='.local/recognition/strokes/'
const archived=load(evidence+'cursive/paired.json').records
const development=load(evidence+'strokes/development.json').records
const reuse=process.argv.includes('--reuse')
const sources=[...archived,...development]
const sourceHash=file=>digest(readFileSync('apps/api/ocr/'+file,'utf8').replaceAll('\r\n','\n'))
const build={modelSet,profileHash,decoder:sourceHash('cursive.js'),readers:sourceHash('readers.js'),
  guard:sourceHash('recipient.js'),alignment:sourceHash('pen.js'),strokeReader:sourceHash('stroke-reader.js')}
const engine='ContentDesk scan 3'
mkdirSync(out,{recursive:true})
const samples=load('examples/recognition/cursive-blind.json')
const unseen=samples.pages.flatMap(p=>p.rows.filter(Boolean))
assert.equal(unseen.length,120)
assert.equal(new Set(unseen).size,120)
assert.ok(unseen.every(s=>!sources.some(r=>r.rows.includes(s))))
assert.equal(samples.sha256,'834d72d37088a7c4a94eea35b5e8854ad9220356c1b31716fa1d509dec5b58d2')

// Optional fast replay for older pages only. Verify the original and the
// actual rendered pixels before reusing archived raw and spelling readings.
async function replay() {
  const require=createRequire(new URL('../../apps/api/ocr/package.json',import.meta.url))
  const list=require('wordlist-english'),english=englishVocabulary(list)
  const vocabulary=digest(JSON.stringify(list)),pages=[]
  for(const r of sources) {
    const bytes=readFileSync('examples/recognition/'+r.file+'.pdf')
    assert.equal(digest(bytes),r.pdf)
    const image=await render(bytes,r.page)
    assert.equal(image.sha256,r.png)
    const fields=r.fields.map(f=>{
      const {stroke,profile,...decoding}=f.decoding
      assert.equal(decoding.vocabulary,vocabulary)
      const baseline=r.file==='cursive-holdout'?f.baseline:f.value
      const {box,readings}=f
      const result=readStrokes(crop(image,box),{value:baseline,readings,decoding},english)
      return {...result,baseline,box}
    })
    pages.push({...r,fields})
  }
  return pages
}

async function run(files,lane) {
  const reader=localReader(),pages=[]
  try {
    for(const file of files) {
      const path='examples/recognition/'+file
      const bytes=readFileSync(path+'.pdf'),manifest=load(path+'.json')
      assert.equal(digest(bytes),manifest.sha256)
      for(const {page,rows,variant,cohort} of manifest.pages) {
        if(file==='cursive' && page<=4)continue
        if(['cursive-blind','cursive-holdout'].includes(file) && page%2!==lane)continue
        const {image,result}=await reader.read({bytes,page,mode:'cursive'})
        assert.equal(result.engine,'ContentDesk scan 4')
        assert.equal(result.modelSet,modelSet)
        assert.equal(digest(Buffer.from(image.data,'base64')),image.sha256)
        // Reproduce Scan 3 before the subsequent c/e check.
        const fields=result.fields.map(({value,box,readings,decoding:{loop,loopProfile,...decoding}})=>({
          value:loop?.before??value,box,readings,decoding,baseline:decoding.stroke?.before??loop?.before??value
        }))
        assert.ok(fields.every(f=>f.decoding.profile===profileHash))
        if(file!=='cursive-blind') {
          const old=sources.find(r=>r.pdf===manifest.sha256 && r.page===page)
          assert.equal(old.png,image.sha256)
          assert.deepEqual(old.rows,rows)
          assert.deepEqual(old.fields.map(f=>[f.box,file==='cursive-holdout'?f.baseline:f.value,f.readings]),
            fields.map(f=>[f.box,f.baseline,f.readings]))
        }
        const record={file,page,variant,cohort:cohort??(variant==='joined pen'?'original':'fonts'),
          pdf:manifest.sha256,png:image.sha256,width:image.width,height:image.height,rows,fields}
        pages.push(record)
        console.log(file,page,score([record],'baseline').correct,'->',score([record]).correct)
      }
    }
    return pages
  }finally{reader.close()}
}
const batches=reuse?[['cursive-blind'],['cursive-blind']]:
  [['cursive-blind','cursive-final','cursive-holdout','cursive-validation'],
   ['cursive-blind','cursive-holdout','cursive-stress','cursive']]
const records=reuse?await replay():[]
records.push(...(await Promise.all(batches.map(run))).flat())
assert.equal(new Set(records.map(r=>r.png)).size,96)
records.sort((a,b)=>a.file.localeCompare(b.file)||a.page-b.page)
for(const cohort of new Set(records.map(r=>r.cohort))) {
  const data=records.filter(r=>r.cohort===cohort)
  console.log(cohort,score(data,'baseline').correct,score(data).correct,score(data).present)
}
writeFileSync(out+'paired.json',JSON.stringify({engine,build,priorPagesReplayed:reuse,records},null,2)+'\n')
