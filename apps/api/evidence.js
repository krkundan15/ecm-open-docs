import { digest, Problem } from './documents.js'
import { inspectPage, recognise, scan, recaptureNotice } from './recognition.js'

export const customer='CUST1001'
export const documentId='e41d0000-0a10-4b34-8de8-000000000004'
const unavailable=()=>new Problem(422,'Broken citation. Verify the original manually.')
const hash=value=>digest(JSON.stringify(value))
// Native text is preferred for migrated releases and rendered statement pages.
// The caller provides a scoped, previously verified Phase 3 reader, never a browser path.
export function citeText(reader,role,ref,phrase,previous) {
  const bytes=reader.read(ref,role)
  const text=new TextDecoder('utf8',{fatal:true}).decode(bytes)
  const start=text.indexOf(phrase)
  if(!phrase || start<0 || start!==text.lastIndexOf(phrase)) throw unavailable()
  const anchor={ref,sha256:digest(bytes),span:[start,start+phrase.length],phrase}
  if(previous && hash(previous)!==hash(anchor)) throw unavailable()
  return anchor
}
export async function seedForms(repo) {
  const revisions=(await repo.list(customer)).filter(r=>r.id===documentId)
  for (const base of [0,1,2,3]) {
    if (revisions.some(r=>r.version===base+1)) continue
    const pages=[
      scan({notice:base?'60 DAYS BEFORE RENEWAL':'30 DAYS BEFORE RENEWAL',amount:'5600 CENTS',hand:base?'90':'30',skew:1}),
      scan({notice:'60 DAYS BEFORE RENEWAL',amount:'600 CENTS',rotation:base===3?0:1,skew:-1,damage:true,
        words:base===3?'SIXTY DAYS':''})
    ]
    const retry=base===2?scan({notice:'60 DAYS BEFORE RENEWAL',amount:'600 CENTS',rotation:3,noise:3,seed:11}):undefined
    await repo.save(customer,{id:documentId,base,filename:'synthetic-form.json',category:'Legal',title:'Renewal form'},
      Buffer.from(JSON.stringify({format:'cd-mono-1',pages,retry})))
  }
}

export function evidenceService(db,{enabled=true,engine='glyph-6',now=Date.now}={}) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS evidence_layers (
      seq INTEGER PRIMARY KEY, anchor TEXT, content TEXT, checksum TEXT
    );
    CREATE INDEX IF NOT EXISTS evidence_anchor ON evidence_layers(anchor,seq);
    CREATE TABLE IF NOT EXISTS evidence_notes (
      seq INTEGER PRIMARY KEY, anchor TEXT, content TEXT, checksum TEXT
    );
    CREATE INDEX IF NOT EXISTS note_anchor ON evidence_notes(anchor,seq);
  `)
  const layers=db.prepare('SELECT * FROM evidence_layers WHERE anchor=? ORDER BY seq DESC')
  const notes=db.prepare('SELECT * FROM evidence_notes WHERE anchor=? ORDER BY seq DESC')
  const save=db.prepare('INSERT INTO evidence_layers(anchor,content,checksum) VALUES(?,?,?)')
  const annotate=db.prepare('INSERT INTO evidence_notes(anchor,content,checksum) VALUES(?,?,?)')
  async function open(repo,{version,page,layer},action='read',input={}) {
    if (![1,2,3,4].includes(version) || ![1,2].includes(page) ||
        (layer!==undefined && (!Number.isSafeInteger(layer)||layer<1))) throw new Problem(400,'Invalid revision or page.')
    const context=()=>repo.evidenceContext(customer,documentId,version,action)
    const {scope,actor}=context()
    const {bytes,record}=await repo.read(customer,documentId,version)
    context()
    const original=JSON.parse(bytes)
    if(original.format!=='cd-mono-1'||!Array.isArray(original.pages)) throw unavailable()
    const data=original.pages[page-1]
    const image=inspectPage(data)
    const anchor={scope,id:documentId,version,receiptId:record.receiptId,sha256:record.sha256,page,pageHash:image.sha256}
    const key=hash(anchor)
    if(action==='recognise') {
      if(!enabled) throw new Problem(409,'Recognition is disabled. Manual review is available.')
      const result={anchor,engine,language:'en-AU',at:now(),...recognise(data)}
      if(version===3 && page===2 && original.retry) result.retry=recaptureNotice(data,original.retry)
      save.run(key,JSON.stringify(result),hash(result))
    }
    const history=layers.all(key)
    const selected=layer===undefined?history[0]:history.find(row=>row.seq===layer)
    if(layer!==undefined&&!selected) throw unavailable()
    const decode=row=>{
      if(digest(row.content)!==row.checksum) throw unavailable()
      const value=JSON.parse(row.content)
      if(hash(value.anchor)!==key) throw unavailable()
      return value
    }
    const result=selected?decode(selected):null
    if(result?.samePage && hash(result.samePage)!==hash(recognise(data).samePage??null))throw unavailable()
    if(result?.retry && (result.retry.firstHash!==image.sha256 ||
        result.retry.secondHash!==inspectPage(original.retry).sha256)) throw unavailable()
    if(result && (result.fields.length!==image.anchors.length || result.fields.some((f,i)=>
      hash(f.polygon)!==hash(image.anchors[i].polygon) || f.label!==image.anchors[i].label ||
      result.text.slice(...f.span)!==f.value))) throw unavailable()
    if(action==='annotate') {
      const {field,value,reason,expected}=input??{}
      if (!Number.isInteger(field) || !image.anchors[field] || typeof value!=='string' || !value.trim() ||
        value.length>120 || typeof reason!=='string' || reason.trim().length<5 || reason.length>300)
        throw new Problem(400,'Enter a value and a reason of at least five characters.')
      if(field===0 && value.includes('?'))throw new Problem(422,'Unresolved notice. Verify against an authoritative source before recording a value.')
      if (expected!==key || (selected?.seq??null)!==(history[0]?.seq??null) ||
          input.layer!==(selected?.seq??null)) throw new Problem(409,'Stale review. Reload the original.')
      const note={anchor,layer:selected?.seq??null,field,polygon:image.anchors[field].polygon,
        actor,at:now(),value:value.trim(),reason:reason.trim(),prior:result?.fields[field].value??null}
      annotate.run(key,JSON.stringify(note),hash(note))
    }
    const corrections=notes.all(key).map(decode).map(({anchor,...n})=>n)
    const fields=image.anchors.map((f,i)=>{
      const detected=result?.fields[i]
      const confirmation=corrections.find(n=>n.layer===(selected?.seq??null) && n.field===i)
      return {...f,...detected,confirmation,requiresReview:!confirmation && (!detected || f.hand ||
        detected.state!=='Matched' || result.conflict || result.partial || page===2 || !enabled)}
    })
    return {id:documentId,customer,version,page,sha256:record.sha256,key,data,image,enabled,
      samePage:result?.samePage,
      retry:result?.retry && {...result.retry,data:original.retry,image:inspectPage(original.retry)},
      layer:selected?.seq??null,history:history.map(h=>h.seq),engine:result?.engine,language:result?.language,
      conflict:result?.conflict,partial:result?.partial,fields,corrections}
  }
  return {open,enabled}
}
