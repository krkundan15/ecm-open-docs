import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { catalogue } from './review/catalog.js'
import { browserTransfer } from './migration/check.js'

const suite=catalogue().filter(c=>c.group==='Phase 3')
const hash=createHash('sha256')
for (const dir of ['apps/api','scripts/migration','scripts/review','scripts','tests']) {
  for (const file of readdirSync(dir).filter(f=>/\.(m?js|html|css)$/.test(f)).sort())
    hash.update(dir+'/'+file).update(readFileSync(dir+'/'+file))
}
const build=hash.digest('hex')
const run=(args)=>execFileSync(process.execPath,args,{encoding:'utf8',timeout:180000,windowsHide:true})
const rows=run(['--test','--test-reporter=./scripts/verification/reporter.js','tests/phase3.test.mjs'])
  .trim().split(/\r?\n/).map(line=>JSON.parse(line))
assert.deepEqual(rows.map(t=>t.name).sort(),suite.filter(c=>c.file).map(c=>c.name).sort())
for (const code of ['P3.1','P3.2']) assert.ok(rows.filter(t=>t.name.startsWith(code+' · ')).length>=5)
assert.ok(rows.every(t=>t.status==='PASS'))
console.log('PASS',rows.length,'service checks')
const browsers=[]
for (const width of [1440,390]) {
  const result=await browserTransfer(width,undefined,width===1440)
  browsers.push(result)
  console.log('PASS',width,'px ·',result.report.records,'records · differences',result.report.differences)
}
const id=browsers[0].exportId
const independent=JSON.parse(run(['scripts/migration/package.js',id]))
assert.deepEqual(independent,browsers[0].report)
const path='.local/phase3/'+id+'/evidence.json'
writeFileSync(path,JSON.stringify({time:new Date().toISOString(),build,runtime:process.version,
  mode:'Synthetic SQLite only',gate:'OPEN',rows,browsers,independent},null,2)+'\n',{flag:'wx'})
console.log('PASS independent reopen ·',path)
console.log('Gates 1, 2 and 3 remain open.')
