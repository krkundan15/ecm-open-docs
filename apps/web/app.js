const $ = id => document.getElementById(id)
const escape = s => String(s).replace(/[&<>"']/g, c => ({'&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;'}[c]))
const icon = name => `<img class="icon" src="/icons/${name}.svg" alt="">`
const initials = c => c.name.split(' ').map(word => word[0]).join('')
const size = n => n < 1024 ? n + ' B' : n < 1048576 ? (n / 1024).toFixed(1)+' KB' : (n / 1048576).toFixed(1)+' MB'
const date = s => new Date(s).toLocaleDateString('en-AU', {day:'numeric',month:'short',year:'numeric'})
const ext = r => r.filename.split('.').pop().toLowerCase()
const kind = r => ['pdf','txt','csv','doc','docx','png','jpg','jpeg','xlsx'].includes(ext(r)) ? ext(r).slice(0,3) : 'file'
const badge = r => `<span class="paper ${kind(r)}">${kind(r)}</span>`
const endpoint = (c, r) => '/api/'+c.id+'/documents'+(r ? '/'+r.id+'/'+r.version : '')
const modal = $('modal')
let session, customer, records = [], selection, activity = false, request = 0, timer
function notify(message) {
  $('toast').textContent = message
  $('toast').hidden = false
  clearTimeout(timer)
  timer = setTimeout(() => $('toast').hidden = true, 4300)
}
async function api(path, options) {
  const response = await fetch(path, options)
  if (!response.ok) throw Error((await response.json()).error || 'Request failed')
  return response
}
function dialog(title, html) {
  modal.innerHTML = `<div class="heading"><h2>${escape(title)}</h2><button aria-label="Close" id="close">${icon('x')}</button></div>${html}`
  $('close').onclick = () => modal.close()
  if (!modal.open) modal.showModal()
}
function sidebar() {
  const q = $('lookup').value.toLowerCase().trim()
  const matches = session.customers.filter(c => (c.name+' '+c.id).toLowerCase().includes(q))
  $('customers').innerHTML = matches.map(c => `<button data-customer="${c.id}" class="person ${customer===c?'chosen':''}"><span class="avatar">${initials(c)}</span><span>${c.name}<small>${c.id}</small></span></button>`).join('') || '<p>No customers found</p>'
  $('customers').querySelectorAll('button').forEach(b => b.onclick = () => choose(matches.find(c=>c.id===b.dataset.customer)))
}
function toggleNav(open) {
  $('rail').classList.toggle('open', open)
  $('shade').hidden = !open
}
async function choose(c, timeline = false, preferred) {
  const token = ++request
  customer = c
  $('reviewLink').hidden=!session.review || c.id!=='CUST1001'
  $('renewalLink').hidden=!session.renewal || c.id!=='CUST1001'
  activity = timeline
  toggleNav(false)
  selection = preferred
  sessionStorage.setItem('contentdesk.customer', c.id)
  records = []
  $('lookup').value = $('query').value = $('category').value = ''
  $('identity').innerHTML = `<span class="avatar">${initials(c)}</span><div><h1>${c.name}</h1><span>${c.id} <b>·</b> ${c.segment}</span></div>`
  $('files').classList.toggle('current', !activity)
  $('activity').classList.toggle('current', activity)
  $('crumb').textContent = activity ? 'Recent activity' : 'Customer files'
  $('heading').textContent = activity ? 'Version activity' : 'Documents'
  sidebar()
  $('rows').textContent = 'Loading documents…'
  $('details').innerHTML = $('count').textContent = ''
  try {
    const data = await (await api(endpoint(c))).json()
    if (token !== request) return
    records = data.sort((a,b) => a.created.localeCompare(b.created) || a.version-b.version)
    render()
  } catch(e) {
    if (token === request) {
      $('rows').innerHTML = `<div class="empty">${escape(e.message)}<button id="retry">Try again</button></div>`
      $('retry').onclick = () => choose(c, timeline)
    }
  }
}
function render() {
  const q = $('query').value.trim().toLowerCase()
  const latest = new Map()
  for (const r of records) if ((latest.get(r.id)?.version || 0) < r.version) latest.set(r.id,r)
  const visible = (activity ? [...records] : [...latest.values()])
    .filter(r => (!$('category').value || r.category === $('category').value) &&
      (r.title+' '+r.filename+' '+r.category).toLowerCase().includes(q))
  if (activity) visible.sort((a,b) => b.created.localeCompare(a.created))
  $('count').textContent = visible.length
  let focus = visible.find(r => r.id === selection?.id && (!activity || r.version === selection.version)) || visible[0]
  selection = focus
  $('rows').innerHTML = visible.length ? `<div class="row labels"><span>Document</span><span>Version</span><span>${activity?'Saved':'Updated'}</span></div>`+visible.map((r,i) =>
    `<button class="row ${r===focus?'selected':''}" data-row="${i}" aria-pressed="${r===focus}">
      <span class="file">${badge(r)}<span>${escape(r.title)}<small>${r.category} · ${size(r.size)}</small></span></span>
      <span><span class="version">v${r.version}</span></span>
      <span class="date">${date(r.created)}</span>${icon('chevron-right')}</button>`).join('') :
    `<div class="empty">${icon('files')}${records.length?'No matching documents':'No documents filed yet'}</div>`
  $('rows').querySelectorAll('button').forEach(b => b.onclick = () => {
    selection = visible[Number(b.dataset.row)]
    render()
    $('rows').querySelector('[aria-pressed=true]').focus({preventScroll:true})
    if (matchMedia('(max-width: 850px)').matches) $('details').scrollIntoView({behavior:'smooth'})
  })
  if (!focus) {
    $('details').innerHTML = '<div class="empty">Select a document to see its versions.</div>'
    return
  }
  details(focus)
}
function details(r) {
  const versions = records.filter(x=>x.id===r.id).sort((a,b)=>b.version-a.version)
  const current = versions[0]
  $('details').innerHTML = `<div class="heading"><h2>Document details</h2><button id="integrity" aria-label="View checksum">${icon('shield-check')}</button></div>
    <button class="preview" id="preview" aria-label="View document information">
    ${r.thumbnail?`<img class="sheet" src="${endpoint(customer,r)}/thumbnail" alt="${escape(r.title)} preview">`:badge(r)}
    <span>${icon('maximize-2')}</span></button>
    <div class="summary"><h3>${escape(r.title)}</h3><small>${escape(r.filename)} · ${size(r.size)}</small></div>
    <button class="primary" id="download">${icon('download')}Download v${r.version}</button>
    ${session.review && /\.(png|jpe?g|pdf)$/i.test(r.filename)?`<button class="outline" id="scanLink">${icon('scan-text')}Read scan · OCR / ICR</button>`:''}
    <button class="outline" id="revise">${icon('plus')}Add revision</button>
    <div class="history"><h4>Version history</h4>${versions.map(v=>`<button data-v="${v.version}" class="revision ${r.version===v.version?'active':''}">
      <span class="dot"></span><span>Version ${v.version} ${v===current?'<em>Current</em>':''}<small>${date(v.created)} · ${size(v.size)}</small></span>${icon('chevron-right')}</button>`).join('')}</div>`
  $('download').onclick = () => download(r,customer)
  if($('scanLink')) $('scanLink').onclick=()=>location.assign('/scan?'+new URLSearchParams({
    customer:customer.id,id:r.id,version:r.version
  }))
  $('revise').onclick = () => upload(current)
  $('preview').onclick = $('integrity').onclick = () => {
    dialog(r.title, `${r.thumbnail?`<img class="large" src="${endpoint(customer,r)}/thumbnail" alt="Sample document">`:''}<p>${escape(r.filename)} · v${r.version} · ${size(r.size)}</p><p>SHA-256 · checked before download</p><code>${r.sha256}</code><button id="get" class="primary">Download v${r.version}</button>`)
    $('get').onclick = () => { modal.close(); download(r, customer) }
  }
  $('details').querySelectorAll('[data-v]').forEach(b=>b.onclick=()=>{
    const v = versions.find(x=>x.version===Number(b.dataset.v))
    details(v)
    $('download').focus()
  })
}
async function download(r,c) {
  try {
    const bytes = await (await api(endpoint(c,r))).arrayBuffer()
    const hash = new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)).toHex()
    if (hash !== r.sha256) throw Error('Integrity check failed. Download blocked.')
    const link = document.createElement('a')
    link.href = URL.createObjectURL(new Blob([bytes], {type:'application/octet-stream'}))
    link.download = r.filename
    link.click()
    setTimeout(()=>URL.revokeObjectURL(link.href),30000)
    notify('SHA-256 verified · '+c.id+' · v'+r.version)
  } catch (e) { notify(e.message) }
}
async function sendFile(c, prior, id, meta, file, button) {
  const headers = value => ({ 'X-Document': encodeURIComponent(JSON.stringify(value)) })
  if (!session.chunkBytes || file.size <= session.chunkBytes)
    return (await api(endpoint(c)+'/'+id, { method:'PUT', body:file, headers:headers(meta) })).json()

  const hash = async bytes => new Uint8Array(await crypto.subtle.digest('SHA-256', bytes)).toHex()
  const intent = { ...meta, size:file.size, sha256:await hash(await file.arrayBuffer()) }
  // Keep only opaque identifiers in this tab. Selecting the same file after reload resumes it.
  const fingerprint = JSON.stringify([c.id, prior?.id, intent])
  const key = 'contentdesk.upload.' + await hash(new TextEncoder().encode(fingerprint))
  const [doc, operation] = (sessionStorage.getItem(key) || id+'/'+crypto.randomUUID()).split('/')
  if (![doc, operation].every(value => /^[a-f0-9-]{36}$/.test(value)) || (prior && doc !== prior.id)) {
    sessionStorage.removeItem(key)
    throw Error('Invalid saved upload. Please retry.')
  }
  sessionStorage.setItem(key, doc+'/'+operation)
  const path = endpoint(c)+'/'+doc+'/uploads/'+operation
  const start = await fetch(path, { method:'POST', headers:headers(intent) })
  if (start.status === 409) sessionStorage.removeItem(key)
  if (!start.ok) throw Error((await start.json()).error)
  let { offset } = await start.json()
  while (offset < file.size) {
    button.textContent = 'Uploading · '+Math.floor(100*offset/file.size)+'%'
    const chunk = file.slice(offset, offset + session.chunkBytes)
    const next = await (await api(path+'?offset='+offset, { method:'PUT', body:chunk })).json()
    if (next.offset <= offset) throw Error('Upload stopped. Please retry.')
    offset = next.offset
  }
  button.textContent = 'Verifying…'
  const saved = await (await api(path+'/commit', { method:'POST' })).json()
  sessionStorage.removeItem(key)
  return saved
}
function upload(prior) {
  const c = customer
  const id = prior?.id || crypto.randomUUID()
  dialog(prior?'Add revision':'Upload document', `<p>${c.name} · ${c.id}</p>
    <form>${prior?`<p>${escape(prior.title)} · Current v${prior.version}</p>`:''}
      <label class="drop">${icon('cloud-upload')}<strong id="filename">Choose a file or drop it here</strong><small>Synthetic files only · Up to 10 MB</small><input aria-label="Choose file" required type="file" id="file"></label>
      ${prior?'':`<label>Document title<input id="title" required maxlength="100" placeholder="e.g. Power of Attorney"></label>
      <label>Category<select id="type">${session.categories.map(x=>`<option>${x}</option>`).join('')}</select></label>`}
      <div id="error" role="alert"></div>
      <button class="primary">${prior?'Save revision':'Upload document'}</button>
    </form>`)
  const form = modal.querySelector('form')
  $('file').onchange = () => {
    const name = $('file').files[0]?.name
    $('filename').textContent = name || 'Choose a file or drop it here'
    if (!prior && name && !$('title').value) $('title').value = name.replace(/\.[^.]+$/,'').slice(0,100)
  }
  form.onsubmit = async event => {
    event.preventDefault()
    const file = $('file').files[0]
    if (!file.size || file.size > session.maxBytes) { $('error').textContent = 'Select a non-empty file up to 10 MB.'; return }
    const meta = {filename:file.name,base:prior?.version || 0,title:$('title')?.value.trim(),category:$('type')?.value}
    const btn = form.querySelector('button')
    $('error').textContent = ''
    for (const field of form.querySelectorAll('input, select')) field.disabled = true
    btn.disabled = true
    btn.textContent = 'Saving…'
    $('close').disabled = true
    modal.oncancel = e => e.preventDefault()
    try {
      const saved = await sendFile(c, prior, id, meta, file, btn)
      modal.close()
      notify(prior?.version===saved.version?'Identical file · existing version kept':'Saved v'+saved.version+' for '+c.id)
      await choose(c,false,saved)
    } catch(e) {
      for (const field of form.querySelectorAll('input, select')) field.disabled = false
      $('error').textContent = e.message
      btn.disabled = false
      btn.textContent = 'Try again'
    } finally { modal.oncancel = null; $('close').disabled = false }
  }
}
try {
  session = await (await api('/api/session')).json()
  $('adminLink').hidden=!session.adminLogin
  $('adminLink').onclick=()=>location.assign('/admin')
  $('reviewLink').hidden=!session.review
  $('reviewLink').onclick=()=>location.assign('/review')
  $('renewalLink').onclick=()=>location.assign('/renewals')
  $('mode').textContent = session.mode==='AWS'?'AWS storage':'Local storage'
  $('category').insertAdjacentHTML('beforeend',session.categories.map(x=>`<option>${x}</option>`).join(''))
  $('menu').onclick = () => toggleNav(true)
  $('shade').onclick = () => toggleNav(false)
  $('lookup').oninput = sidebar
  $('lookup').onkeydown = e => { if(e.key==='Enter') $('customers').querySelector('button')?.click() }
  $('query').oninput = $('category').onchange = render
  $('files').onclick = () => choose(customer)
  $('activity').onclick = () => choose(customer,true)
  $('upload').onclick = () => upload()
  $('help').onclick = $('storage').onclick = () => dialog('Using ContentDesk', `<p>${session.mode==='AWS'?'This session stores files in private S3 and metadata in DynamoDB.':'This session saves files on this computer in SQLite.'} Use synthetic data only.</p><p>Find a customer by ID, confirm their name and upload a document. Select a document to add a revision, or pick a version to download it.</p><p>Every download is checked against its saved SHA-256. Recent activity shows filings for the selected customer.</p>`)
  const selectedCustomer = sessionStorage.getItem('contentdesk.customer') || sessionStorage.getItem('casedesk.customer')
  await choose(session.customers.find(c=>c.id===selectedCustomer) || session.customers[0])
} catch(e) { $('rows').textContent = e.message }
