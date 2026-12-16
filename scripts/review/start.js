import { mkdirSync, writeFileSync } from 'node:fs'
import { once } from 'node:events'
import { randomUUID } from 'node:crypto'
import { playwright } from '../verification/browser.js'
import { reviewQueue } from './controller.js'
import { catalogue } from './catalog.js'
import { execute } from './execute.js'

const url = new URL('./index.html',import.meta.url).href

// No public HTTP control endpoint. Only this Playwright window's main frame
// can approve a transition, and it can never provide an executable command.
export async function openReview({ page, cases, run, path, save }) {
  const assets = new Set([url,new URL('./client.js',url).href,new URL('./review.css',url).href])
  await page.route('**/*',r=>assets.has(r.request().url()) ? r.continue() : r.abort())
  let previous = -1
  const queue = reviewQueue(cases,run,state=>{
    if (state.revision !== previous) {
      previous=state.revision
      save({ current:state.current, total:cases.length, state:state.state, events:state.log })
    }
    if (!page.isClosed()) page.evaluate(s=>window.updateReview?.(s),state).catch(()=>{})
  })
  function trusted(source) {
    if (source.page !== page || source.frame !== page.mainFrame() || source.frame.url() !== url)
      throw Error('Review unavailable.')
  }
  await page.exposeBinding('reviewSession',source=>{
    trusted(source)
    return { cases,path,state:queue.snapshot() }
  })
  await page.exposeBinding('reviewDecision',(source,action,version)=>{
    trusted(source)
    queue.act(action,version)
    return queue.snapshot()
  })
  await page.goto(url)
  await page.locator('#decisions button').waitFor()
  if (cases.every(test=>test.group===cases[0].group))
    await page.evaluate(group=>{document.title='ContentDesk · '+group+' Playwright review'},cases[0].group)
  return queue
}

async function start() {
  const phase=[3,4,5,6,7,8,9,10].find(n=>process.argv.includes('--phase'+n))
  const group=phase?'Phase '+phase:null
  const cases = catalogue().filter(test=>!group || test.group===group)
  const file = '.local/reviews/'+new Date().toISOString().replaceAll(':','-')+'-'+randomUUID().slice(0,8)+'.json'
  mkdirSync('.local/reviews',{recursive:true})
  const browser = await playwright().chromium.launch({channel:'chrome',headless:false,args:['--start-maximized']})
  try {
    const page = await browser.newPage({viewport:null})
    const queue = await openReview({ page,cases,run:execute,path:file,save:record=>{
      writeFileSync(file,JSON.stringify(record,null,2)+'\n',{mode:0o600})
    } })
    console.log('ContentDesk ·',cases.length,'tests waiting for individual approval. Review log:',file)
    await once(page,'close')
    await queue.settled()
  } finally { await browser.close() }
}
if (import.meta.main) await start()
