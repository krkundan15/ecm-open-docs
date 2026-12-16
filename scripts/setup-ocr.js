// Explicit setup only. The API and benchmark never retrieve model files.
import { existsSync, mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { directory, verifiedFile } from '../apps/api/ocr/model-files.js'
import models from '../apps/api/ocr/models.json' with { type:'json' }
import { digest } from '../apps/api/documents.js'

mkdirSync(directory,{recursive:true})
for(const {file,url,sha256} of models) {
  const path=join(directory,file)
  if(!existsSync(path)) {
    const response=await fetch(url,{signal:AbortSignal.timeout(300_000)})
    if(!response.ok)throw Error('Cannot fetch '+file+' ('+response.status+')')
    const bytes=Buffer.from(await response.arrayBuffer())
    if(digest(bytes)!==sha256)throw Error('Unexpected download for '+file)
    writeFileSync(path,bytes,{flag:'wx'})
  }
  verifiedFile(file)
  console.log('Verified',file)
}
