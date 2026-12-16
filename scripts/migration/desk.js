import { once } from 'node:events'
import { ensure } from '../../apps/api/migration-package.js'
import { digest } from '../../apps/api/documents.js'
import { fixture, mapping, contract, statement } from '../phase3-fixtures.js'
import { playwright } from '../verification/browser.js'
import { savePackage, verifySaved } from './package.js'

const url=new URL('index.html',import.meta.url).href
export async function openDesk(page,{persist=false}={}) {
  const assets=new Set(['index.html','desk.css','client.js'].map(name=>new URL(name,url).href))
  const f=await fixture()
  try {
    let step='mapping', preview=f.job.preview({...mapping,Legal:''}), report, copy, exportId, evidence
    const initial=[contract,statement].map(ref=>digest(f.job.read(ref,'Legal')))
    function compare() {
      const matches=[contract,statement].map((ref,i)=>digest(f.job.read(ref,'Legal'))===initial[i])
      ensure(matches.every(Boolean) && f.unchanged(),'Historical verification failed.')
      return {agreement:matches[0],statement:matches[1],unchanged:true}
    }
    const snapshot=()=>({step,preview,status:f.job.status(),report,copy,exportId,evidence})
    function decide(action,value) {
      if (action==='state') return snapshot()
      ensure(action===step,'Stale action. Reload the page.')
      if (step==='mapping') {
        ensure(['','Counsel'].includes(value),'Unknown enterprise role.')
        preview=f.job.preview({...mapping,Legal:value})
        if (preview.unresolved.length===0) step='interrupt'
      } else if (step==='interrupt') {
        f.interrupt(true)
        try { f.job.copy(mapping) }
        catch (error) { if (!error.message.includes('partition interrupted')) throw error }
        finally { f.interrupt(false) }
        ensure(f.job.status().checkpoints===3,'Unexpected checkpoint.')
        step='restart'
      } else if (step==='restart') {
        f.restart()
        f.restrict()
        preview=f.job.preview(mapping)
        ensure(preview.access.length===1,'Expected an access change.')
        try { f.job.copy(mapping) }
        catch (error) { if (!error.message.includes('require review')) throw error }
        ensure(f.job.status().quarantine,'Missing quarantine.')
        step='approve'
      } else if (step==='approve') {
        ensure(value===preview.review,'The preview is stale.')
        const result=f.job.copy(mapping,{approval:preview.review})
        report=result.report
        copy={copied:result.copied,reused:result.reused}
        if (persist) {
          exportId=savePackage(result)
          ensure(verifySaved(exportId).watermark===report.watermark)
        }
        step='switch'
      } else if (step==='switch' || step==='reverse') {
        const forward=step==='switch'
        f.job.switchRoute(forward?'destination':'source')
        evidence=compare()
        step=forward?'reverse':'complete'
      } else throw Error('Exercise complete.')
      return snapshot()
    }
    await page.route('**/*',r=>assets.has(r.request().url()) ? r.continue() : r.abort())
    await page.exposeBinding('transfer',({frame},action,value)=>{
      ensure(frame===page.mainFrame() && frame.url()===url,'Invalid window.')
      return decide(action,value)
    })
    await page.goto(url)
    await page.locator('[data-step="mapping"]').waitFor()
    return {close:f.close,summary:()=>({...snapshot(),history:f.job.history()})}
  } catch (error) { f.close(); throw error }
}

if (import.meta.main) {
  const browser=await playwright().chromium.launch({channel:'chrome',headless:false,args:['--start-maximized']})
  let desk
  try {
    const page=await browser.newPage({viewport:null})
    desk=await openDesk(page,{persist:true})
    await once(page,'close')
  } finally { desk?.close(); await browser.close() }
}
