import { parentPort,workerData,Worker } from 'node:worker_threads'
import { drill } from './drill.js'
import { capacity } from './capacity.js'
import { readiness } from './readiness.js'
import { campaign } from './campaign.js'
import { exampleNotice } from './notice-source.js'
import { learningDrill } from './learning.js'

const learningTasks=['dataset','withdrawal','evaluation']
if(parentPort && learningTasks.includes(workerData?.task))parentPort.postMessage(learningDrill(workerData.task))

if(parentPort && workerData?.task==='rehearse')parentPort.postMessage(drill())
if(parentPort && workerData?.task==='capacity')parentPort.postMessage(capacity())
if(parentPort && workerData?.task==='readiness')parentPort.postMessage(await readiness())
if(parentPort && workerData?.task==='campaignA')parentPort.postMessage(await campaign('A'))
if(parentPort && workerData?.task==='campaignB')parentPort.postMessage(await campaign('B'))
if(parentPort && workerData?.task==='noticeProof')parentPort.postMessage(exampleNotice())

export function operationsWorker(task='rehearse') {
  if(!['capacity','rehearse','readiness','campaignA','campaignB','noticeProof',...learningTasks].includes(task))throw Error('Unexpected operation')
  const worker=new Worker(new URL(import.meta.url),{workerData:{task},execArgv:[]})
  return new Promise((resolve,reject)=>{
    worker.once('message',resolve)
    worker.once('error',reject)
    worker.once('exit',code=>reject(Error('Rehearsal stopped before reporting ('+code+')')))
  })
}
