import { generateKeyPairSync } from 'node:crypto'
import { recognise,scan,inspectPage } from '../recognition.js'
import { digest } from '../documents.js'
import { authenticate,certify } from './inventory.js'

const scopeKey=({tenant,customer,document,revision,page})=>JSON.stringify([tenant,customer,document,revision,page])
const valid=s=>s && [s.tenant,s.customer,s.document].every(v=>typeof v==='string'&&/^[A-Za-z0-9_-]{1,100}$/.test(v))
  &&Number.isSafeInteger(s.revision)&&s.revision>0&&Number.isSafeInteger(s.page)&&s.page>0
const notice=/^[1-9][0-9] DAYS (BEFORE|AFTER) (RENEWAL|EXPIRY)$/

// The trusted native issuer and filing authority are independent of OCR.
// Never replace the pixel observation, write a reviewer note or train from it.
export function verifyNotice(image,scope,proof,trust) {
  const field=recognise(image).fields[0]
  const result={raw:field.value,pageHash:inspectPage(image).sha256,source:null,manual:true}
  if(!proof)return {...result,state:'No source'}
  try {
    const original=authenticate(proof.issued,trust.issuer)
    const filing=authenticate(proof.filed,trust.filer)
    if(!valid(scope)||!valid(original)||!valid(filing)||scopeKey(scope)!==scopeKey(original)||
      scopeKey(scope)!==scopeKey(filing)||filing.pageHash!==result.pageHash||
      filing.sourceHash!==digest(JSON.stringify(proof.issued))||!notice.test(original.printedNotice))
      throw Error('Wrong evidence')
    const candidate=original.printedNotice
    if(field.value.length!==candidate.length||![...field.value].every((c,i)=>c===candidate[i]||c==='?'))
      return {...result,state:'Conflict'}
    if(field.value!==candidate && (!field.occlusions.some(r=>r.total&&r.position===0) || !/^\?[0-9] DAYS /.test(field.value)))
      return {...result,state:'Unresolved'}
    return {...result,state:'Source verified',source:candidate,sourceHash:filing.sourceHash}
  }catch{return {...result,state:'Untrusted source'}}
}

// Isolated synthetic issuing system. It signs the native field before creating
// the only raster. No private key, issuer input or label enters recognise().
export function noticeLab() {
  const issuer=generateKeyPairSync('ed25519'),filer=generateKeyPairSync('ed25519')
  const trust={issuer:issuer.publicKey,filer:filer.publicKey}
  function issue(scope,input) {
    const issued=certify({...scope,printedNotice:input.notice},issuer.privateKey)
    const image=scan(input)
    const filed=certify({...scope,pageHash:inspectPage(image).sha256,sourceHash:digest(JSON.stringify(issued))},filer.privateKey)
    return {image,proof:{issued,filed}}
  }
  return {issue,trust}
}

export function exampleNotice() {
  const scope={tenant:'north',customer:'CUST1001',document:'sample-0',revision:1,page:1}
  const lab=noticeLab()
  const {image,proof}=lab.issue(scope,{notice:'10 DAYS BEFORE RENEWAL',amount:'27500 CENTS',hand:'10',skew:-1,noise:9,damage:true})
  return {image,without:verifyNotice(image,scope,null,lab.trust),withSource:verifyNotice(image,scope,proof,lab.trust),
    mismatched:verifyNotice(image,{...scope,revision:2},proof,lab.trust)}
}
