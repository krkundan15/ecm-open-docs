import { fileURLToPath } from 'node:url'
import { join } from 'node:path'
import { readFileSync } from 'node:fs'
import { digest } from '../documents.js'
import models from './models.json' with { type:'json' }

export const directory=fileURLToPath(new URL('../../../.local/recognition-trial/',import.meta.url))
export const modelSet=digest(JSON.stringify(models))
export function verifiedFile(name) {
  const spec=models.find(m=>m.file===name)
  if(!spec) throw Error('Unknown model')
  const file=join(directory,name)
  if(digest(readFileSync(file))!==spec.sha256) throw Error('Model checksum mismatch for '+name)
  return file
}
