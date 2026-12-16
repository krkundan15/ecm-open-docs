import test from 'node:test'
import assert from 'node:assert/strict'
import {DatabaseSync} from 'node:sqlite'
import {randomUUID} from 'node:crypto'
import {readFileSync} from 'node:fs'
import {repository,digest} from '../apps/api/documents.js'
import {sqlite} from '../apps/api/sqlite.js'
import {scans} from '../apps/api/scans.js'
import {modelSet} from '../apps/api/ocr/model-files.js'
import {lines,detect,polygon,validBox,digits} from '../apps/api/ocr/layout.js'
import {score} from '../scripts/recognition/score.js'
import {symbols,logLikelihood,candidates,rescore} from '../apps/api/ocr/cursive.js'
import {protectRecipient} from '../apps/api/ocr/recipient.js'
import {describe,align,stations,rate} from '../apps/api/ocr/pen.js'
import {readStrokes,profileHash} from '../apps/api/ocr/stroke-reader.js'
import {readLoops,evidence,loopHash,repeatedWord} from '../apps/api/ocr/loop-reader.js'
import {letterViews} from '../apps/api/ocr/loops.js'
import {compare,confusions,linesOf} from '../scripts/recognition/letter-score.js'

// Test the service contract independently of the optional CPU runtime.
const box=[2,3,25,10]
const cropHash=b=>digest(JSON.stringify(b))

test('P4.2 · local c and e features conceal the expected letter and reject weak evidence',()=>{
  const gray=Buffer.alloc(210*60,255)
  for(let x=18;x<190;x++)gray[(30+Math.round(7*Math.sin(x/5)))*210+x]=8
  const line={gray,width:210,height:60}
  assert.deepEqual(letterViews(line,'echo case'),letterViews(line,'ceho ease'))
  assert.deepEqual(evidence([1,2,3,-.3],'e'),{votes:3,median:1.5})
  assert.deepEqual(evidence([-2,-1],'c'),{votes:2,median:1.5})
  for(const scores of [[2],[.1,.4],[1,1,-1],[NaN,1]])assert.equal(evidence(scores,'e'),undefined)
  const noImage={get width(){throw Error('Ineligible text reached visual inference')}}
  const known=new Set(['mark'])
  for(const value of ['acct 012','AEe','one.two','A/C 502','ee_abc','e'.repeat(65)]) {
    const old={value,readings:{'PP-OCRv6':value,'TrOCR base':'other'},decoding:{}}
    assert.equal(readLoops(noImage,old,{known}).value,value)
  }
  const name='dear marlen'
  const held={value:name,readings:{'PP-OCRv6':name,'TrOCR base':'dear alien'},decoding:{withheld:{proposal:'dear marten'}}}
  assert.equal(readLoops(noImage,held,{known}).value,name)
})

test('P4.2 · repeated letters require a unique common candidate and visual or independent support',()=>{
  const make=words=>({known:new Set(words),common:new Set(words)})
  const fakeViews=[{patches:Array.from({length:8},()=>Array(321).fill(0))}]
  assert.equal(repeatedWord('aeeess',0,fakeViews,'access',make(['access'])).to,'access')
  assert.equal(repeatedWord('aeeess',0,fakeViews,'absent',make(['access'])),undefined)
  assert.equal(repeatedWord('aeeess',0,fakeViews,'access',make(['access','aeecss'])),undefined)
  assert.equal(repeatedWord('aeeess',0,fakeViews,'access',make(['access','aeeess'])),undefined)
  assert.equal(repeatedWord('Aeeess',0,fakeViews,'access',make(['access'])),undefined)
})

test('P4.2 · c to e and e to c confusions are separate from missing letters and case errors',()=>{
  assert.deepEqual(confusions('collect','colleet'),{ce:1,ec:0})
  assert.deepEqual(confusions('access','aeeess'),{ce:2,ec:0})
  assert.deepEqual(confusions('free','frec'),{ce:0,ec:1})
  assert.deepEqual(confusions('Chris','chris'),{ce:0,ec:0})
  assert.deepEqual(confusions('receive','receve'),{ce:0,ec:0})
})

test('P4.2 · eight-style evaluation separates new names and unseen styles from development',()=>{
  const read=path=>JSON.parse(readFileSync(path))
  const root='docs/native-recognition/'
  const prior=read(root+'strokes/paired.json').records
  const development=read(root+'hands/development.json').records
  const first=read(root+'hands/first-test.json').records
  const {records,historical,build,engine}=read(root+'hands/paired.json')
  assert.equal(engine,'ContentDesk scan 4')
  assert.equal(build.loopHash,loopHash)
  assert.equal(build.modelSet,modelSet)
  assert.equal(digest(JSON.stringify(read('apps/api/ocr/loop-profile.json'))),loopHash)
  const old=new Set([...prior,...development,...first].flatMap(r=>r.rows.map(t=>t.toLowerCase())))
  const seenStyles=new Set([...development,...first].map(p=>p.style))
  const labels=new Set()
  const file=read('examples/recognition/cursive-transfer.json')
  assert.equal(file.sha256,digest(readFileSync('examples/recognition/cursive-transfer.pdf')))
  assert.equal(file.sha256,'6ae5e434e33a9992de2a0da057bb2911b3456e87edba748e56b37daa58b390c9')
  assert.equal(new Set(records.map(p=>p.png)).size,32)
  assert.equal(compare(first).before.correct,196)
  assert.equal(compare(first).after.correct,226)
  const groups=new Set(records.map(p=>p.style))
  assert.equal(groups.size,8)
  assert.deepEqual([...groups].filter(s=>!seenStyles.has(s)),['Oval hand','Fine loops','Lucida Calligraphy'])
  for(const style of groups)for(const kind of ['phrases','names'])
    assert.equal(score(records.filter(p=>p.style===style && p.kind===kind)).present,10)
  for(const [i,r] of records.entries()) {
    const {page,style,family,kind,variant,rows}=r
    assert.deepEqual({page,style,family,kind,variant,rows},file.pages[i])
    assert.equal(r.pdf,file.sha256)
    for(const {truth} of linesOf(r))if(truth) {
      assert.ok(!old.has(truth.toLowerCase()))
      labels.add(truth.toLowerCase())
    }
    for(const f of r.fields) {
      const {loop,loopProfile}=f.decoding
      assert.equal(loopProfile,loopHash)
      assert.ok(validBox(f.box,r.width,r.height))
      assert.equal(f.baseline,loop?.before??f.value)
      const words=f.baseline.split(' ')
      if(loop) {
        assert.ok(loop.scales.length>=1 && loop.scales.length<=5)
        assert.ok(loop.profile>=0 && loop.profile<=3)
        assert.ok(loop.edits.length>0 && loop.edits.length<=2)
        for(const edit of loop.edits) {
          assert.equal(words[edit.index],edit.from)
          const chars=[...edit.from]
          for(const letter of edit.letters) {
            if(edit.reason)assert.ok(letter.support>=-1 || edit.reason==='second reader')
            else assert.ok(letter.median>=.5 && letter.votes*4>=3*loop.scales.length)
            assert.equal(letter.replacement,({e:'c',c:'e',n:'r',m:'r',a:'o'})[chars[letter.at]])
            chars[letter.at]=letter.replacement
          }
          assert.equal(chars.join(''),edit.to)
          words[edit.index]=edit.to
          if(edit.name)assert.equal(f.state,'Check possible name')
        }
      }
      assert.equal(words.join(' '),f.value)
    }
  }
  assert.equal(labels.size,160)
  assert.equal(historical.length,180)
  for(const page of historical) {
    const source=[...prior,...development,...first].find(p=>p.png===page.png)
    assert.deepEqual(page.rows,source.rows)
    assert.deepEqual(page.fields.map(f=>[f.box,f.baseline]),source.fields.map(f=>
      [f.box,['development','first'].includes(page.cohort)?f.baseline:f.value]))
  }
  const s=compare(records)
  assert.equal(s.after.correct-s.before.correct,s.fixed-s.regressed)
  assert.ok(s.after.ce+s.after.ec<s.before.ce+s.before.ec)
  assert.deepEqual([s.before.correct,s.after.correct,s.fixed,s.regressed],[116,138,23,1])
  assert.deepEqual([s.before.ce,s.after.ce,s.before.ec,s.after.ec],[46,18,3,6])
  assert.deepEqual([s.after.invented,s.after.missed,s.after.extra],[0,0,0])
  const names=compare(records.filter(p=>p.kind==='names'))
  assert.deepEqual([names.before.correct,names.after.correct,names.after.present],[51,63,80])
  const novel=compare(records.filter(p=>!seenStyles.has(p.style)))
  assert.deepEqual([novel.before.correct,novel.after.correct,novel.after.present],[48,50,60])
  const replay=compare(historical.filter(p=>p.cohort.startsWith('blind')))
  assert.deepEqual([replay.before.correct,replay.after.correct],[115,120])
})

test('P4.2 · stroke alignment compares complete paths and preserves repeated letters',()=>{
  const frame=id=>Float64Array.from({length:40},(_,i)=>Number(i===id))
  const glyph=id=>({width:rate,shape:Array.from({length:stations},()=>frame(id))})
  const model={e:glyph(1),c:glyph(2)}
  const frames=Array.from({length:rate*4},(_,i)=>frame(i<2*rate?2:1))
  const fixed=align(model,frames,'eeee')
  const fit=align(model,frames,'eeee',{e:'ec'})
  assert.equal(fit.text,'ccee')
  assert.equal(fit.cost,0)
  assert.ok(fixed.cost>fit.cost)
  assert.deepEqual(fit.path.map(p=>[p.start,p.end]),[[0,10],[10,20],[20,30],[30,40]])
  assert.equal(align(model,frames.slice(0,5),'e'),undefined)
})

test('P4.2 · stroke proposals exclude blank, oversized, protected and non-text inputs',()=>{
  const blank={width:240,height:50,gray:Buffer.alloc(12000,255)}
  assert.equal(describe(blank,10),undefined)
  assert.equal(describe({width:2000,height:1000},10),undefined)
  const blocked={get width(){throw Error('Ineligible line reached the stroke reader')}}
  for(const value of ['Number one','00 ref','invoice no.','file_id','isolated','n '.repeat(35)+'end']) {
    const original={value,readings:{'PP-OCRv6':value,'TrOCR base':'other'},decoding:{edits:[]}}
    const result=readStrokes(blocked,original)
    assert.equal(result.value,value)
    assert.equal(result.decoding.profile,profileHash)
    assert.equal(result.decoding.stroke,undefined)
  }
  const value='call marlen'
  const old={value,readings:{'PP-OCRv6':value,'TrOCR base':'rejected'},decoding:{edits:[],withheld:{proposal:'call marten'}}}
  assert.equal(readStrokes(blocked,old).value,value)
  assert.equal(readStrokes(blocked,{...old,decoding:{edits:[]},readings:{...old.readings,'TrOCR base':value}}).value,value)
  const gray=Buffer.from(blank.gray)
  for(let x=30;x<210;x++)gray[20*240+x]=5
  for(const scale of [.9,1.35])assert.ok(describe({...blank,gray},10,scale).every(row=>row.every(Number.isFinite)))
})

test('P4.2 · recipient spellings require aligned independent support after a cue',()=>{
  const suggestion={value:'send to martin',readings:{'PP-OCRv6':'send to marlin','TrOCR base':'send a martin'},
    decoding:{edits:[{index:2,from:'marlin',to:'martin'}]}}
  const held=protectRecipient(suggestion)
  assert.equal(held.value,'send to marlin')
  assert.deepEqual(held.decoding.edits,[])
  assert.equal(held.decoding.withheld.proposal,'send to martin')
  assert.deepEqual(protectRecipient(held),held)
  suggestion.readings['TrOCR base']='Send to Martin.'
  assert.deepEqual(protectRecipient(suggestion),suggestion)
})

test('P4.2 · CTC line likelihood sums every alignment and keeps repeated letters separate',()=>{
  const frames=[[.2,.5,.3],[.4,.3,.3],[.1,.5,.4],[.3,.3,.4]]
  const sums=new Map()
  function enumerate(t,last,text,probability) {
    if(t===frames.length) {
      sums.set(text,(sums.get(text)??0)+probability)
      return
    }
    frames[t].forEach((p,i)=>enumerate(t+1,i,text+(i===last?'':symbols[i]),probability*p))
  }
  enumerate(0,0,'',1)
  for(const [text,p] of sums)assert.ok(Math.abs(Math.exp(logLikelihood(frames,text))-p)<1e-10)
  assert.equal(logLikelihood(frames.slice(0,2),'aa'),-Infinity)
  assert.equal(logLikelihood(frames,'1'),-Infinity)
})

test('P4.2 · spelling suggestions protect recognised words, codes, numbers and names with capitals',()=>{
  const common=new Set(['the','lake','like','invoice','cheek','check'])
  const vocab={common,known:new Set([...common,'loke'])}
  for(const text of ['the cheek','the loke','the Lake','the Leke','the leke 002','leke','the leke!','the leke@example']) {
    assert.deepEqual(candidates(text,'something',vocab),[])
  }
  assert.deepEqual(candidates('the leke','the leke',vocab),[])
  assert.deepEqual(candidates('the leke','the lake',vocab)[0].options,['lake','like'])
})

test('P4.2 · two visual scores and an unambiguous candidate are required to change a word',()=>{
  const text='the leke'
  const choices=[{index:1,word:'leke',options:['lake','like']}]
  function frames(a,i) {
    return Array.from(text,(char,j)=>symbols.map(c=>j===5?
      (c==='a'?a:c==='i'?i:c==='e'?1-a-i:0):Number(char===c)))
  }
  const clear=frames(.2,.002),weak=frames(.00001,.00001),tie=frames(.14,.15)
  const result=rescore(text,choices,[clear,clear])
  assert.equal(result.value,'the lake')
  assert.equal(result.edits[0].from,'leke')
  for(const views of [[clear],[clear,weak],[weak,clear],[tie,tie]]) {
    assert.deepEqual(rescore(text,choices,views),{value:text,edits:[]})
  }
})
function setup(t) {
  const store=sqlite(':memory:'),db=new DatabaseSync(':memory:')
  const ref={customer:'CUST1002',id:randomUUID(),version:1,page:1}
  let grant=true
  const repo=repository(store,'test',[ref.customer],{actor:'tester',authorise:()=>grant})
  const bytes=Buffer.from('synthetic')
  const save=base=>repo.save(ref.customer,{id:ref.id,base,title:'test',category:'Legal',filename:'file.png'},
    base?Buffer.from('replacement'):bytes)
  const reader={
    async read({mode,bytes:request,page,check,region}){
      const data=Buffer.from(request.toString()+page)
      const image={data:data.toString('base64'),sha256:digest(data),width:48,height:20,pages:2}
      const area=region??box
      const field={box:area,polygon:polygon(area),value:'008',span:[0,3],cropHash:cropHash(area)}
      reader.beforeReturn?.()
      return {image,hashes:check.map(b=>validBox(b,48,20)?cropHash(b):null),
        result:mode?{mode,engine:'test',text:'008\n',fields:[field]}:null}
    }
  }
  const service=scans(db,{reader})
  const open=(action,input,change={})=>service.open(repo,{...ref,...change},action,input)
  const run=async (mode='digits')=>open('recognise',{mode,expected:(await open()).key})
  t.after(()=>{store.close();db.close()})
  return {repo,ref,db,reader,save,store,service,open,run,revoke:()=>{grant=false},bytes}
}
const note=view=>({expected:view.key,field:0,layer:view.layer,value:'009',reason:'Verified original',actor:'spoof'})

test('P4.1 · scan notes keep the server actor and exact historical revision without carrying confirmation forward',async t=>{
  const {repo,save,ref,open,run,bytes}=setup(t)
  await save(0)
  const a=await run()
  assert.ok(a.fields[0].requiresReview)
  const confirmed=await open('annotate',note(a))
  assert.equal(confirmed.notes[0].actor,'tester')
  assert.equal(confirmed.fields[0].confirmation,'009')
  assert.equal(confirmed.fields[0].value,'008')
  const b=await run()
  assert.ok(b.fields[0].requiresReview)
  assert.equal((await open('read',{}, {layer:a.layer})).fields[0].confirmation,'009')
  await assert.rejects(open('annotate',note(a),{layer:a.layer}),{status:409})
  await assert.rejects(open('read',{}, {page:2,layer:a.layer}),{status:422})
  await save(1)
  assert.equal((await open('read',{}, {version:2})).layer,null)
  await assert.rejects(open('recognise',{mode:'print',expected:a.key},{version:2}),{status:409})
  assert.deepEqual((await repo.read(ref.customer,ref.id,1)).bytes,bytes)
})

test('P4.1 · scan processing rejects wrong scopes, malformed regions and revocation during inference',async t=>{
  const {db,reader,store,ref,service,open,save,revoke}=setup(t)
  await save(0)
  const view=await open()
  await assert.rejects(service.open(repository(store,'other',[ref.customer]),ref),{status:404})
  await assert.rejects(open('read',{}, {customer:'CUST1001'}),{status:404})
  for(const region of [[0,0,9.5,9],[0,1,-1,18],{},null,[0,0,9000,22]]) {
    await assert.rejects(open('recognise',{mode:'print',region,expected:view.key}),{status:400})
  }
  await assert.rejects(open('recognise',{mode:'other',expected:view.key}),{status:400})
  reader.beforeReturn=revoke
  await assert.rejects(open('recognise',{mode:'cursive',expected:view.key}),{status:404})
  assert.equal(db.prepare('SELECT COUNT(*) n FROM scan_events').get().n,0)
})

test('P4.1 · offline scan review accepts only valid manual areas while recognition is disabled',async t=>{
  const {db,reader,repo,ref,save}=setup(t)
  await save(0)
  const disabled=scans(db,{enabled:false,reader})
  const a=await disabled.open(repo,ref)
  await assert.rejects(disabled.open(repo,ref,'recognise',{mode:'print',expected:a.key}),{status:409})
  const input={...note(a),field:null,region:box}
  const b=await disabled.open(repo,ref,'annotate',input)
  assert.equal(b.notes[0].layer,null)
  assert.deepEqual(b.notes[0].box,box)
  await assert.rejects(disabled.open(repo,ref,'annotate',{...input,region:[0,0,50,30]}),{status:400})
})

test('P4.1 · independent crop hashes reject displaced regions even with a recalculated event checksum',async t=>{
  const {db,save,open,run}=setup(t)
  await save(0)
  const a=await run()
  const data=JSON.parse(db.prepare('SELECT content FROM scan_events WHERE seq=?').get(a.layer).content)
  data.fields[0].box[0]++
  data.fields[0].polygon=polygon(data.fields[0].box)
  const changed=JSON.stringify(data)
  db.prepare('UPDATE scan_events SET content=?,checksum=? WHERE seq=?').run(changed,digest(changed),a.layer)
  await assert.rejects(open(),{status:422})
})

test('P4.2 · line segmentation keeps separate digits, rejects empty images and separates print columns',()=>{
  const page={width:100,height:40,gray:Buffer.alloc(4000,255)}
  assert.deepEqual(lines(page),[])
  assert.deepEqual(digits(page),[])
  for(let y=8;y<32;y++)for(const x of [5,6,7,44,45,46])page.gray[y*100+x]=0
  assert.equal(digits(page).length,2)
  assert.equal(lines(page).length,1)
  const map=Float32Array.from(page.gray,x=>Number(!x))
  const detected=detect(map,100,40,200,80)
  assert.equal(detected.length,2)
  assert.ok(detected.every(b=>validBox(b,200,80)))
})

test('P4.2 · whole-field precision penalises lost zeros, duplicate guesses, blank inventions and omissions',()=>{
  const slots=[{rows:['001','a','','b','x'],height:100,fields:['01','a','z','','x','x'].map((value,i)=>({
    value,box:[0,Math.min(i,4)*20,20,10]}))}]
  const s=score(slots)
  assert.equal(s.proposed,5)
  assert.equal(s.precision,1/5)
  assert.equal(s.recall,1/4)
  assert.equal(s.extra,1)
  assert.equal(s.missed,1)
  assert.equal(s.invented,1)
  assert.equal(score([{...slots[0],fields:[]}]).precision,null)
})

test('P4.2 · archived CPU outputs reconcile to the pinned model set and 72 complete synthetic PDF pages',()=>{
  const load=file=>JSON.parse(readFileSync(file,'utf8'))
  const all=[]
  for(const key of ['benchmark','stress']) {
    const {records,modelSet:recorded,pilot}=load('docs/native-recognition/'+key+'.json')
    assert.equal(pilot,false)
    assert.equal(recorded,modelSet)
    for(const mode of ['print','digits','cursive']) {
      const prefix='examples/recognition/'+mode+(key==='stress'?'-stress':'')
      const {pages,sha256}=load(prefix+'.json')
      assert.equal(digest(readFileSync(prefix+'.pdf')),sha256)
      const subset=records.filter(r=>r.mode===mode)
      assert.deepEqual(subset.map(r=>r.page),pages.filter(p=>key==='stress'||p.page>4).map(p=>p.page))
      for(const r of subset) {
        assert.equal(sha256,r.pdf)
        assert.deepEqual(r.rows,pages[r.page-1].rows)
        assert.ok(r.fields.every(f=>validBox(f.box,960,720)))
      }
      all.push(...subset)
    }
  }
  assert.equal(new Set(all.map(r=>r.png)).size,72)
  for(const [mode,correct,proposed,present] of [['print',159,160,160],['digits',117,117,120],['cursive',112,120,120]]) {
    const result=score(all.filter(r=>r.mode===mode))
    assert.deepEqual([result.correct,result.proposed,result.present,result.invented],[correct,proposed,present,0])
  }
})

test('P4.2 · paired cursive evidence preserves previous pixels, labels and raw readings across all cohorts',()=>{
  const load=file=>JSON.parse(readFileSync(file,'utf8'))
  const root='docs/native-recognition/'
  const {build,records}=load(root+'cursive/paired.json')
  const prior=['benchmark','stress'].flatMap(key=>load(root+key+'.json').records.filter(r=>r.mode==='cursive'))
  assert.equal(build.modelSet,modelSet)
  assert.equal(records.length,48)
  assert.equal(new Set(records.map(r=>r.png)).size,48)
  const labels=new Map(),vocabularies=new Set()
  for(const r of records) {
    if(!labels.has(r.file)) {
      const path='examples/recognition/'+r.file
      const manifest=load(path+'.json')
      assert.equal(digest(readFileSync(path+'.pdf')),manifest.sha256)
      labels.set(r.file,manifest)
    }
    const data=labels.get(r.file)
    assert.equal(r.pdf,data.sha256)
    assert.deepEqual(r.rows,data.pages[r.page-1].rows)
    for(const f of r.fields) {
      assert.ok(validBox(f.box,r.width,r.height))
      assert.equal(f.baseline,f.readings['PP-OCRv6']||f.readings['TrOCR base']||'')
      const words=f.baseline.split(' ')
      for(const edit of f.decoding.edits) {
        assert.equal(words[edit.index],edit.from)
        words[edit.index]=edit.to
      }
      assert.equal(words.join(' '),f.value)
      vocabularies.add(f.decoding.vocabulary)
    }
    if(['original','fonts'].includes(r.cohort)) {
      const earlier=prior.find(p=>p.png===r.png)
      assert.equal(r.pdf,earlier.pdf)
      assert.deepEqual(r.fields.map(f=>[f.box,f.readings,f.baseline]),
        earlier.fields.map(f=>[f.box,f.readings,f.value]))
    }
  }
  assert.equal(vocabularies.size,1)
  for(const [key,n,before,after] of [['original',20,12,19],['fonts',100,100,100],
    ['fresh',60,40,53],['controls',20,17,18],['final',20,12,17],['names',20,17,18]]) {
    const group=records.filter(r=>r.cohort===key)
    const old=score(group,'baseline'),now=score(group)
    assert.deepEqual([old.correct,now.correct,now.present,now.proposed,now.invented],[before,after,n,n,0])
  }
})

test('P4.2 · the stroke benchmark separates training, development and unseen lines and preserves prior readings',()=>{
  const load=file=>JSON.parse(readFileSync(file,'utf8'))
  const root='docs/native-recognition/'
  const previous=load(root+'cursive/paired.json').records
  const first=load(root+'strokes/development.json').records
  const {build,records,engine}=load(root+'strokes/paired.json')
  assert.equal(engine,'ContentDesk scan 3')
  assert.equal(build.modelSet,modelSet)
  assert.equal(build.profileHash,profileHash)
  assert.equal(records.length,96)
  assert.equal(new Set(records.map(r=>r.png)).size,96)
  assert.equal(first.length,24)
  assert.equal(score(first).correct,113)
  assert.equal(score(first,'baseline').correct,87)
  const earlier=[...previous,...first]
  const priorLabels=new Set(earlier.flatMap(r=>r.rows))
  const files=new Map(),unseen=new Set()
  for(const r of records) {
    if(!files.has(r.file)) {
      const path='examples/recognition/'+r.file
      const manifest=load(path+'.json')
      assert.equal(digest(readFileSync(path+'.pdf')),manifest.sha256)
      files.set(r.file,manifest)
    }
    const file=files.get(r.file),page=file.pages[r.page-1]
    assert.equal(r.pdf,file.sha256)
    assert.deepEqual(r.rows,page.rows)
    if(page.cohort)assert.equal(r.cohort,page.cohort)
    if(r.file==='cursive-blind') {
      assert.equal(r.pdf,'834d72d37088a7c4a94eea35b5e8854ad9220356c1b31716fa1d509dec5b58d2')
      for(const line of r.rows.filter(Boolean)) {
        assert.ok(!priorLabels.has(line) && !unseen.has(line))
        unseen.add(line)
      }
    } else {
      const old=earlier.find(p=>p.png===r.png)
      assert.equal(old.pdf,r.pdf)
      assert.deepEqual(r.fields.map(f=>[f.box,f.readings,f.baseline]),
        old.fields.map(f=>[f.box,f.readings,r.file==='cursive-holdout'?f.baseline:f.value]))
    }
    for(const {box,value,readings,baseline,decoding} of r.fields) {
      assert.ok(validBox(box,r.width,r.height))
      assert.equal(decoding.profile,profileHash)
      const words=(readings['PP-OCRv6']||readings['TrOCR base']).split(' ')
      for(const edit of decoding.edits)words[edit.index]=edit.to
      assert.equal(words.join(' '),baseline)
      if(decoding.stroke) {
        assert.equal(decoding.stroke.before,baseline)
        assert.ok(decoding.stroke.edits.length<=2)
        for(const {index,from,to,gain,name} of decoding.stroke.edits) {
          assert.equal(words[index],from)
          assert.equal(from.length,to.length)
          assert.ok(gain>0)
          if(decoding.withheld)assert.equal(name,false)
          words[index]=to
        }
      }
      assert.equal(words.join(' '),value)
    }
  }
  assert.equal(unseen.size,120)
  const group=(...keys)=>records.filter(r=>keys.includes(r.cohort))
  assert.equal(score(group('original','controls','fresh')).present,100)
  assert.equal(score(group('final','names'),'baseline').correct,35)
  assert.equal(score(group('final','names')).correct,40)
  assert.equal(score(group('business','recipients')).correct,119)
  assert.equal(score(group('fonts')).correct,100)
  assert.equal(score(records).invented,0)
  for(const [key,before,after] of [['blindBusiness',46,58],['blindNames',50,57]]) {
    const pages=group(key)
    assert.equal(score(pages,'baseline').correct,before)
    const s=score(pages)
    assert.deepEqual([s.correct,s.present,s.proposed,s.missed,s.extra],[after,60,60,0,0])
  }
  const blind=group('blindBusiness','blindNames')
  assert.deepEqual([score(blind,'baseline').edits,score(blind).edits,score(blind).chars],[33,6,1774])
  for(const page of blind)for(const field of page.fields) {
    const truth=page.rows[Math.floor((field.box[1]+field.box[3]/2)*page.rows.length/page.height)]
    if(field.baseline===truth)assert.equal(field.value,truth)
  }
})
