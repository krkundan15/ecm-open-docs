const $=id=>document.getElementById(id)
const ref=new URLSearchParams(location.search)
const base='/api/evidence/scans/'+['customer','id'].map(k=>encodeURIComponent(ref.get(k))).join('/')
const canvas=$('pageView'),context=canvas.getContext('2d')
const coords=['x','y','w','h']
const names={print:'Print',digits:'Handwritten numbers',cursive:'Cursive'}
let view,original,index=-1,region,start

function draw(box) {
  context.drawImage(original,0,0)
  const line=Math.max(2,canvas.width/320)
  context.lineWidth=line
  if(!region)for(const f of view.fields) {
    context.strokeStyle='#08695460'
    context.strokeRect(...f.box)
  }
  if(box) {
    context.strokeStyle='#b46402'
    context.fillStyle='#f5ae2324'
    context.fillRect(...box)
    context.strokeRect(...box)
  }
}
function select(i,custom) {
  index=i
  region=custom
  const field=view.fields[index]
  const box=region??field?.box
  draw(box)
  $('reset').disabled=!region
  $('run').textContent=region?'Read selected line':'Read page'
  $('fields').querySelectorAll('button').forEach((b,j)=>b.setAttribute('aria-pressed',String(i===j)))
  $('editor').hidden=!box
  $('citation').textContent=[
    view.id+' / v'+view.version+' / page '+view.page,
    'Original SHA-256 '+view.sha256,'Rendition SHA-256 '+view.image.sha256,
    box && 'Region [left, top, width, height] '+JSON.stringify(box),
    field && 'Grayscale crop SHA-256 '+field.cropHash,
    view.engine && view.engine+' / model set '+view.modelSet,
    field?.decoding && field.decoding.decoder+' / vocabulary SHA-256 '+field.decoding.vocabulary,
    field?.decoding?.profile && 'Stroke profile SHA-256 '+field.decoding.profile,
    field?.decoding?.loopProfile && 'Letter classifier SHA-256 '+field.decoding.loopProfile
  ].filter(Boolean).join('\n')
  coords.forEach((k,j)=>$(k).value=(box??[0,0,canvas.width,canvas.height])[j])
  if(!box)return
  const crop=$('crop')
  crop.width=box[2];crop.height=box[3]
  crop.getContext('2d').drawImage(original,...box,0,0,crop.width,crop.height)
  $('state').textContent=field?.confirmation?'Manually reviewed':field?.state??'Manual selection'
  $('region').textContent=field?'Reading '+(i+1):'Selected region'
  const edits=field?.decoding?.edits??[]
  $('spelling').hidden=!edits.length
  $('changes').textContent=edits.map(e=>e.from+' → '+e.to).join(' · ')
  const stroke=field?.decoding?.stroke
  $('strokes').hidden=!stroke
  if(stroke) {
    const name=stroke.edits.some(e=>e.name)
    $('shapeTitle').textContent=name?'Check possible name':'Check letter shapes'
    $('shapeChanges').textContent=stroke.edits.map(e=>e.from+' → '+e.to).join(' · ')
    $('shapeHint').textContent=name?
      'The strokes suggest a different name. Check each letter against the original before saving.':
      'This suggestion uses a synthetic handwriting profile. Compare the changed letters with the original.'
  }
  const loop=field?.decoding?.loop
  $('letterCheck').hidden=!loop
  $('letterChanges').replaceChildren()
  if(loop) {
    const name=loop.edits.some(e=>e.name)
    const ce=loop.edits.some(e=>e.letters.some(l=>/[ce]/.test(l.replacement)))
    $('letterTitle').textContent=name?'Check the highlighted name':ce?'Check c and e':'Check the highlighted letters'
    $('letterHint').textContent=loop.edits.some(e=>e.reason)?
      'Repeated letters may look alike. The spelling check found one common English match. Verify it against the scan.':
      'The reader compared '+loop.scales.length+' views of the same handwriting. '+
      (name?'Verify the name letter by letter before saving.':'Compare the highlighted letters with the original.')
    for(const [i,edit] of loop.edits.entries()) {
      if(i)$('letterChanges').append(' · ')
      for(const word of [edit.from,edit.to]) {
        if(word===edit.to)$('letterChanges').append(' → ')
        for(const [j,char] of [...word].entries()) {
          if(edit.from[j]===edit.to[j])$('letterChanges').append(char)
          else {
            const mark=document.createElement('mark')
            mark.textContent=char
            $('letterChanges').append(mark)
          }
        }
      }
    }
  }
  $('readings').replaceChildren()
  const readings=Object.entries(field?.readings??{})
  if(edits.length)readings.push(['Wider view',field.decoding.alternate])
  if(stroke)readings.push(['Before shape check',stroke.before])
  if(loop)readings.push(['Before letter check',loop.before])
  for(const [name,value] of readings) {
    const p=document.createElement('p'),label=document.createElement('small')
    label.textContent=name
    p.append(label,document.createTextNode(value||'No reading'))
    $('readings').append(p)
  }
  const initial=[stroke,loop].find(step=>step?.edits.some(e=>e.name && e.from[0]!==e.to[0]))
  const choose=initial && !field.confirmation
  $('initialChoices').hidden=!choose
  $('nameOptions').replaceChildren()
  if(choose)for(const text of new Set([initial.before,field.value])) {
    const option=document.createElement('button')
    option.type='button'
    option.textContent=text
    option.onclick=()=>{
      $('value').value=text
      $('value').focus()
    }
    $('nameOptions').append(option)
  }
  $('value').value=choose?'':field?.confirmation??field?.value??''
  $('reason').value=''
  $('save').disabled=!!view.layer && view.layer!==view.layers[0]
}
function render() {
  $('desk').hidden=false
  $('title').textContent=view.title
  $('ref').textContent='Scan review · '+view.customer+' · Version '+view.version
  $('page').replaceChildren(...Array.from({length:view.image.pages},(_,i)=>new Option(i+1,i+1)))
  $('page').value=view.page
  $('layer').replaceChildren(...view.layers.map(n=>new Option('#'+n,n)))
  if(!view.layer)$('layer').add(new Option('Manual',''))
  $('layer').value=view.layer??''
  $('run').disabled=$('mode').disabled=!view.enabled
  $('source').textContent='Verified · Page '+view.page+' of '+view.image.pages
  canvas.width=view.image.width;canvas.height=view.image.height
  $('progress').textContent=view.layer?view.fields.filter(f=>!f.requiresReview).length+' / '+view.fields.length+' reviewed':'Manual'
  $('instructions').textContent=view.layer?
    names[view.mode]+' · '+(view.region?'Selected line':'Full page')+' · '+
    (view.fields.length?'Check each reading and any missed lines against the page.':'No lines detected. Select a region for manual review.'):
    'Choose a reading mode for this page, or drag across a line to record a manual observation.'
  $('fields').replaceChildren()
  view.fields.forEach((f,i)=>{
    const b=document.createElement('button'),s=document.createElement('small'),v=document.createElement('b')
    v.textContent=(i+1)+'. '+(f.confirmation??(f.value||'No reading'))
    s.textContent=f.confirmation?'Manually reviewed':f.state+' · Review required'
    b.append(v,s)
    b.onclick=()=>select(i)
    $('fields').append(b)
  })
  $('history').textContent='Review history ('+view.notes.length+')'
  $('notes').replaceChildren()
  for(const n of view.notes) {
    const p=document.createElement('p')
    p.textContent=(n.layer?'#'+n.layer:'Manual')+' · '+n.value+' · '+n.reason+' · '+n.actor+' · '+JSON.stringify(n.box)
    $('notes').append(p)
  }
  select(index,region)
}
async function load(page,layer,action='',input) {
  $('desk').inert=true
  $('error').textContent=''
  $('status').textContent=action==='run'?'Reading locally. Large pages may take a minute…':'Verifying revision and page…'
  try {
    const query=new URLSearchParams({page,version:ref.get('version')})
    if(layer)query.set('layer',layer)
    const response=await fetch(base+(action?'/'+action:'')+'?'+query,{
      method:action?'POST':'GET',headers:{'Content-Type':'application/json'},body:JSON.stringify(input)
    })
    const data=await response.json()
    if(!response.ok)throw Error(data.error)
    const bytes=Uint8Array.fromBase64(data.image.data)
    if(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)).toHex()!==data.image.sha256)
      throw Error('Page verification failed.')
    const bitmap=await createImageBitmap(new Blob([bytes],{type:'image/png'}))
    original?.close()
    original=bitmap
    view=data
    if(action!=='note') {
      index=view.fields.length?0:-1
      region=undefined
      if(view.mode)$('mode').value=view.mode
    }
    render()
    $('status').textContent=action==='note'?'Review saved for this page and layer.':
      !view.enabled?'Recognition is disabled. Select a region to record a manual review.':
      'Synthetic documents only. Confirm each value against the original before use.'
  }catch(error) {
    $('error').textContent=error.message
    $('status').textContent='The request could not be completed.'
    if(view){$('page').value=view.page;$('layer').value=view.layer??''}
  }finally{$('desk').inert=false}
}
function point(event) {
  const rect=canvas.getBoundingClientRect()
  return [Math.max(0,Math.min(canvas.width,Math.round((event.clientX-rect.left)*canvas.width/rect.width))),
    Math.max(0,Math.min(canvas.height,Math.round((event.clientY-rect.top)*canvas.height/rect.height)))]
}
function box([x,y]) {
  return [Math.min(x,start[0]),Math.min(y,start[1]),Math.abs(x-start[0]),Math.abs(y-start[1])]
}
function choose(bounds) {
  const [x,y,w,h]=bounds
  if(w<8 || h<8 || x+w>canvas.width || y+h>canvas.height) {
    draw(region??view.fields[index]?.box)
    $('error').textContent='Select a region of at least 8 × 8 pixels within the page.'
    return
  }
  $('error').textContent=''
  select(-1,bounds)
}
canvas.onpointerdown=e=>{if(e.isPrimary){start=point(e);canvas.setPointerCapture(e.pointerId)}}
canvas.onpointermove=e=>{if(start && e.isPrimary)draw(box(point(e)))}
canvas.onpointerup=e=>{if(start && e.isPrimary){choose(box(point(e)));start=null}}
canvas.onpointercancel=()=>{start=null;draw(region??view.fields[index]?.box)}
$('coordinates').onsubmit=e=>{e.preventDefault();choose(coords.map(k=>$(k).valueAsNumber))}
$('reset').onclick=()=>select(view.fields.length?0:-1)
$('page').onchange=()=>load($('page').value)
$('layer').onchange=()=>load(view.page,$('layer').value)
$('run').onclick=()=>load(view.page,null,'run',{expected:view.key,mode:$('mode').value,region})
$('note').onsubmit=e=>{
  e.preventDefault()
  load(view.page,view.layer,'note',{expected:view.key,layer:view.layer,field:region?null:index,
    region,value:$('value').value,reason:$('reason').value})
}
load(1)
