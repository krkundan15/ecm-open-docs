import {digest,Problem} from './documents.js'
import {localReader} from './ocr/client.js'
import {polygon,validBox} from './ocr/layout.js'

const hash=value=>digest(JSON.stringify(value))
const broken=()=>new Problem(422,'Broken scan citation. Check the original revision.')
const stale=()=>new Problem(409,'Page or review changed. Reload the page.')
const bad=()=>new Problem(400,'Invalid scan request.')
const modes=['print','digits','cursive']

export function scans(db,{enabled=true,reader=localReader()}={}) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS scan_events(
      seq INTEGER PRIMARY KEY, anchor TEXT NOT NULL, kind TEXT NOT NULL,
      content TEXT NOT NULL, checksum TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS scan_page ON scan_events(anchor,kind,seq);
  `)
  const history=db.prepare('SELECT seq FROM scan_events WHERE anchor=? AND kind=? ORDER BY seq DESC')
  const get=db.prepare('SELECT seq,content,checksum FROM scan_events WHERE anchor=? AND kind=? AND seq=?')
  const notes=db.prepare("SELECT seq,content,checksum FROM scan_events WHERE anchor=? AND kind='note' ORDER BY seq DESC")
  const save=db.prepare('INSERT INTO scan_events(anchor,kind,content,checksum) VALUES(?,?,?,?)')
  async function open(repo,{customer,id,version,page,layer},action='read',input={}) {
    if(!Number.isSafeInteger(page)||page<1||page>100 ||
      (layer!==undefined && (!Number.isSafeInteger(layer)||layer<1)) ||
      !['read','recognise','annotate'].includes(action) || !input || typeof input!=='object' || Array.isArray(input) ||
      (action==='recognise' && (layer!==undefined || !modes.includes(input.mode))))throw bad()
    const context=()=>repo.evidenceContext(customer,id,version,action)
    const {scope,actor}=context()
    if(action==='recognise' && !enabled)throw new Problem(409,'Recognition is disabled. Manual review is available.')
    if(action!=='read' && (typeof input.expected!=='string' || !/^[0-9a-f]{64}$/.test(input.expected)))throw bad()
    const {bytes,record}=await repo.read(customer,id,version)
    const ref={scope,id,version,receipt:record.receiptId,sha256:record.sha256,page}
    const anchor=hash(ref)
    const list=()=>history.all(anchor,'layer').map(({seq})=>seq)
    const decode=row=>{
      if(!row || digest(row.content)!==row.checksum)throw broken()
      const data=JSON.parse(row.content)
      if(hash(data.ref)!==anchor)throw broken()
      return {...data,seq:row.seq}
    }
    const layers=list()
    const current=layers[0]??null
    const selected=layer??current
    let result=selected===null?null:decode(get.get(anchor,'layer',selected))
    const corrections=notes.all(anchor).map(decode)
    const inputBox=input.region
    if(inputBox!==undefined && !validBox(inputBox,6000,6000))throw bad()
    const prior=result?.fields??[]
    const check=[...prior.map(f=>f.box),...corrections.map(n=>n.box)]
    if(inputBox)check.push(inputBox)
    context()
    const {image,hashes,result:reading}=await reader.read({bytes,page,check,
      ...(action==='recognise' && {mode:input.mode,region:inputBox})})
    context()
    const key=hash([anchor,image.sha256,image.width,image.height])
    if(digest(Buffer.from(image.data,'base64'))!==image.sha256 ||
        page>image.pages || (result && result.key!==key))throw broken()
    function verify(f,index) {
      if(!validBox(f.box,image.width,image.height) || !hashes[index] || hashes[index]!==f.cropHash ||
          hash(polygon(f.box))!==hash(f.polygon))throw broken()
    }
    prior.forEach((f,i)=>{
      verify(f,i)
      if(result.text.slice(...f.span)!==f.value)throw broken()
    })
    corrections.forEach((n,i)=>{
      verify(n,prior.length+i)
      if(n.key!==key || (n.field!==null && n.layer===selected &&
        (prior[n.field]?.cropHash!==n.cropHash || hash(prior[n.field].box)!==hash(n.box))))throw broken()
    })
    if(action!=='read' && (key!==input.expected || (list()[0]??null)!==current))throw stale()
    function append(kind,content) {
      const event={...content,ref,key,actor,at:Date.now()}
      context()
      const seq=save.run(anchor,kind,JSON.stringify(event),hash(event)).lastInsertRowid
      return {...event,seq}
    }
    if(action==='recognise') {
      result=append('layer',reading)
      layers.unshift(result.seq)
    }
    if(action==='annotate') {
      const {reason,value,field}=input
      if(selected!==current || input.layer!==selected)throw stale()
      if(typeof reason!=='string'||reason.trim().length<5||reason.length>300||
        typeof value!=='string'||!value.trim()||value.length>512)throw bad()
      const existing=Number.isSafeInteger(field)?prior[field]:null
      if(inputBox ? field!==null || !hashes.at(-1) : !existing)throw bad()
      const box=inputBox??existing.box
      const note=append('note',{field,layer:selected,box,polygon:polygon(box),
        cropHash:inputBox?hashes.at(-1):existing.cropHash,value:value.trim(),
        reason:reason.trim(),prior:existing?.value??null})
      corrections.unshift(note)
    }
    context()
    const fields=(result?.fields??[]).map((f,i)=>{
      const confirmation=corrections.find(n=>n.layer===result.seq && n.field===i)
      return {...f,requiresReview:!confirmation,confirmation:confirmation?.value}
    })
    return {customer,id,version,page,sha256:record.sha256,title:record.title,image,key,enabled,
      layer:result?.seq??null,layers,mode:result?.mode,engine:result?.engine,modelSet:result?.modelSet,
      region:result?.region,fields,notes:corrections.map(({ref,key,...n})=>n)}
  }
  return {open,close:reader.close}
}
