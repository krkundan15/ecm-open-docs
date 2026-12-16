const $ = id => document.getElementById(id)
function add(parent,tag,text,cls) {
  const el = document.createElement(tag)
  if (text != null) el.textContent = text
  if (cls) el.className = cls
  parent.append(el)
  return el
}
let session, latest, selected = 0
const titles = { ready:'Awaiting approval', running:'Running', passed:'Passed · Review result',
  failed:'Failed · Blocked', held:'Rejected · On hold', complete:'Review complete' }

function modal(title, wide = false) {
  $('content').replaceChildren()
  $('modalTitle').textContent = title
  $('dialog').classList.toggle('wide',wide)
  $('dialog').showModal()
  return $('content')
}
function showHistory() {
  const content = modal('Review log')
  add(content,'p','Saved on this computer in '+session.path)
  if (!latest.log.length) add(content,'p','No test has been approved yet.')
  const list = add(content,'ol')
  for (const event of latest.log.slice().reverse()) {
    const item = add(list,'li')
    add(item,'strong',event.title)
    add(item,'div',new Date(event.time).toLocaleTimeString('en-AU')+' · '+event.action)
    if (event.result) add(item,'pre',JSON.stringify(event.result,null,2))
  }
}
function preview(index) {
  const test = session.cases[index]
  const content = modal('Test '+(index+1)+' · '+test.kind)
  add(content,'h2',test.title)
  add(content,'p',test.expected)
  if (test.file) add(content,'pre','tests/'+test.file)
  const events = latest.log.filter(e=>e.id===test.id && e.result)
  for (const event of events) add(content,'pre',JSON.stringify(event.result,null,2))
  add(content,'p',index < latest.current ? 'Accepted' : 'Preview only. Approval is available on the current test.')
}
function list(scroll) {
  const q = $('search').value.toLowerCase().trim()
  const nav = $('queue')
  nav.replaceChildren()
  let previous
  session.cases.forEach((test,index)=>{
    if (q && ![test.title,test.group,test.kind,test.file,test.code,index+1].join(' ').toLowerCase().includes(q)) return
    if (previous !== test.group) add(nav,'h3',test.group)
    previous = test.group
    const done = index < latest.current
    const item = add(nav,'button',null,'item'+(done?' done':''))
    add(item,'small',done?'✓':String(index+1).padStart(2,'0'))
    add(item,'span',test.title)
    item.title = test.title
    if (index === latest.current) item.setAttribute('aria-current','step')
    item.onclick = ()=>preview(index)
  })
  if (!nav.childElementCount) add(nav,'p','No matching tests')
  if (scroll) {
    const item = nav.querySelector('[aria-current]')
    if (item) {
      nav.scrollTop = item.offsetTop-nav.offsetTop-50
      nav.scrollLeft = item.offsetLeft-nav.offsetLeft
    }
  }
}
function film(index) {
  selected = index
  const frame = latest.frames[index]
  $('film').hidden = !frame
  if (!frame) { $('shot').removeAttribute('src'); return }
  $('shot').src = frame.image
  $('shot').alt = frame.title
  $('frames').replaceChildren()
  latest.frames.forEach((f,i)=>{
    const item = add($('frames'),'button',i+1)
    item.title = f.title
    item.setAttribute('aria-pressed',String(i===index))
    item.onclick = ()=>film(i)
  })
  add($('frames'),'span',frame.title)
}
function decision(label,action,primary=false) {
  const version = latest.revision
  const button = add($('decisions'),'button',label,primary?'primary':null)
  button.onclick = async event => {
    if (event.detail > 1) return
    for (const b of $('decisions').children) b.disabled = true
    try {
      const next = await window.reviewDecision(action,version)
      render(next)
    } catch {
      $('warning').textContent = 'The session was interrupted. Reload to reconnect before continuing.'
    }
  }
}
function render(next) {
  if (!session || (latest && next.revision < latest.revision)) return
  const changed = latest?.current !== next.current
  const {current,state,result,frames} = next
  latest = next
  const total = session.cases.length
  $('state').className = state
  $('state').textContent = titles[state]
  $('count').textContent = current+' / '+total+' accepted'
  $('progress').max = total
  $('progress').value = current
  $('decisions').replaceChildren()
  $('data').replaceChildren()
  $('output').replaceChildren()
  $('warning').textContent = ''
  $('elapsed').textContent = result ? (result.duration/1000).toFixed(2)+' s' : ''
  film(frames.length-1)
  if (changed) {
    $('search').value=''
    list(true)
    document.querySelector('main').scrollTop=0
    window.scrollTo(0,0)
  }
  if (state==='complete') {
    $('index').textContent = 'Session finished'
    $('title').textContent = 'All '+total+' tests accepted'
    $('expectation').hidden=true
    $('meta').textContent = 'Local review only · Enterprise approval stays separate'
    $('output').textContent = 'The decision log is saved in '+session.path
    $('hint').textContent = 'You may close this window.'
    const open = add($('decisions'),'button','Review log','primary')
    open.onclick = showHistory
    return
  }
  const test = session.cases[current]
  $('index').textContent='Test '+(current+1)+' of '+total+'  /  '+test.group
  $('title').textContent = test.title
  $('expected').textContent=test.expected
  $('meta').textContent = [test.kind,test.code,test.file && 'tests/'+test.file].filter(Boolean).join('  ·  ')
  if (state==='ready') {
    const stages = test.id==='original' ? ['Find Power of Attorney in the customer workspace','Select version 1 and inspect its checksum','Verify the downloaded file against the original'] :
      test.id==='windows' ? ['Start with a minimal PATH','Check pnpm and Node versions','Verify the exit code'] :
      test.id==='phase2-demo' ? ['Release and edit an agreement','Seal and reconcile a statement batch','Verify a reprint after expiry'] :
      test.kind.startsWith('Playwright') ? ['Open a disposable browser session','Perform the actions and capture each checkpoint','Review the result and inspect the captures'] :
      test.id==='restore-million' ? ['Write and back up encrypted revisions','Remove only the temporary source and restore from backup','Reconcile one million receipts and clean up'] :
      test.id.startsWith('inventory-') ? ['Write encrypted samples and sign their manifests','Reopen every store and independently reconstruct its inventory','Check recovery and companion workloads, then remove temporary records'] :
      test.id==='paired-trials' ? ['Freeze the comparison protocol','Time verified retrieval, recovery, ingestion and first pages','Review paired bounds and the decision to continue coexistence'] :
      test.id==='four-cells' ? ['Increase volume across four cells','Mix reads, indexing, OCR, reports and two moves','Verify isolation, pressure and simulated zone loss'] :
      test.id==='volume' ? ['Encrypt one million revisions','Reopen the database and verify every receipt','Sample both tenants and remove the temporary database'] :
      test.id==='population' ? ['Create 10,000 synthetic documents','Restore an encrypted copy in isolation','Compare all 18 required counters'] :
      ['Run only the named test in a fresh Node process','Display the actual assertion outcome here','Wait for your decision before continuing']
    stages.forEach((stage,i)=>{
      const line = add($('output'),'div',null,'stage')
      add(line,'b',i+1)
      add(line,'span',stage)
    })
    $('hint').textContent = 'Paused. Only this test will run.'
    decision('Approve & run test','run',true)
  } else if (state==='running') {
    $('output').textContent=frames.length ? 'Playwright is capturing the browser.' : 'Executing the approved test…'
    $('hint').textContent='The next test is locked.'
  } else {
    $('output').textContent=result.summary
    if (result.details) {
      const block = add($('data'),'details')
      add(block,'summary','Inspect measured output')
      add(block,'pre',JSON.stringify(result.details,null,2))
      block.open=!frames.length
    }
    if (state==='passed') {
      $('hint').textContent='Accepting this result leaves the next test paused.'
      decision('Reject & hold','hold')
      decision('Approve retry','run')
      decision(current+1===total?'Accept & finish':'Accept & continue','accept',true)
    } else {
      $('hint').textContent='Only a passing retry can be accepted.'
      decision('Approve retry','run',true)
    }
  }
}
$('close').onclick=()=>$('dialog').close()
$('history').onclick=()=>session && showHistory()
$('search').oninput=()=>list(false)
$('current').onclick=()=>{ $('search').value=''; list(true) }
$('zoom').onclick=()=>{
  const frame=latest.frames[selected]
  const img=add(modal(frame.title,true),'img')
  img.src=frame.image
  img.alt=frame.title
}
window.updateReview=render
if (window.reviewSession) window.reviewSession().then(data=>{session=data;render(data.state)})
