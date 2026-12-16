import {readFileSync,writeFileSync,mkdirSync} from 'node:fs'
import {digest} from '../../apps/api/documents.js'
import {localReader} from '../../apps/api/ocr/client.js'
import {modelSet} from '../../apps/api/ocr/model-files.js'
import {summarise} from './score.js'
const reader=localReader(), records=[]
let engine
const pilot=process.argv.includes('--pilot')
const stress=process.argv.includes('--stress')
const report='.local/recognition/'+(stress?'stress':pilot?'pilot':'benchmark')+'.json'
mkdirSync('.local/recognition',{recursive:true})
try {
  for(const mode of ['cursive','digits','print']) {
    const prefix='examples/recognition/'+mode+(stress?'-stress':'')
    const bytes=readFileSync(prefix+'.pdf')
    const manifest=JSON.parse(readFileSync(prefix+'.json'))
    if(manifest.sha256!==digest(bytes))throw Error('Fixture mismatch')
    for(const {page,variant,quality,rows,columns} of manifest.pages) {
      if(!stress && (page<=4)!==pilot)continue
      const {image,result}=await reader.read({bytes,page,mode})
      if(result.modelSet!==modelSet || digest(Buffer.from(image.data,'base64'))!==image.sha256)throw Error('Rendition mismatch')
      const fields=result.fields.map(({value,readings,box,agreement,decoding})=>({value,readings,box,agreement,decoding}))
      if(engine && result.engine!==engine)throw Error('Reader changed during run')
      engine=result.engine
      records.push({mode,page,variant,quality,rows,pdf:manifest.sha256,png:image.sha256,height:image.height,
        ...(stress && {columns,width:image.width}),fields})
      console.log(mode,page,fields.length)
    }
    console.log(summarise(records.filter(r=>r.mode===mode)))
    writeFileSync(report,JSON.stringify({modelSet,engine,pilot,records},null,2)+'\n')
  }
} finally {reader.close()}
