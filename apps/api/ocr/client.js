import {fork} from 'node:child_process'
import {Problem} from '../documents.js'

const unavailable=()=>new Problem(503,'Reader unavailable. Run the local OCR setup or open the original manually.')
export function localReader() {
  let child,job,idle
  function finish(error,result) {
    clearTimeout(job.timer)
    if(error) job.reject(error)
    else job.resolve(result)
    job=null
    idle=setTimeout(close,90_000).unref()
  }
  function close() {
    if(job)finish(unavailable())
    clearTimeout(idle)
    child?.kill()
    child=null
  }
  function start() {
    const proc=fork(new URL('./worker.js',import.meta.url),[],{
      execArgv:['--max-old-space-size=768'],windowsHide:true,serialization:'advanced',
      stdio:['ignore','ignore','ignore','ipc']
    })
    proc.on('message',data=>{
      if(child!==proc || !job)return
      finish(data.error?new Problem(data.status,data.error):null,data)
    })
    const stop=()=>{ if(child===proc)close() }
    proc.once('exit',stop)
    proc.once('error',stop)
    return proc
  }
  async function read(input) {
    if(job)throw new Problem(429,'Another page is being processed. Please retry shortly.')
    clearTimeout(idle)
    child??=start()
    return new Promise((resolve,reject)=>{
      job={resolve,reject,timer:setTimeout(()=>{
        finish(new Problem(504,'Page took too long. Select a smaller region.'))
        close()
      },120_000)}
      child.send(input,error=>{if(error && job?.resolve===resolve)close()})
    })
  }
  return {read,close}
}
