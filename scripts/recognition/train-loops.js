import {readFileSync,writeFileSync,mkdirSync} from 'node:fs'
import assert from 'node:assert/strict'
import {render,crop} from '../../apps/api/ocr/render.js'
import {digest} from '../../apps/api/documents.js'
import {letterViews,margin,scales} from '../../apps/api/ocr/loops.js'
import {align,describe,sample,stations} from '../../apps/api/ocr/pen.js'
import original from '../../apps/api/ocr/pen-profile.json' with {type:'json'}

const read=file=>JSON.parse(readFileSync('docs/native-recognition/'+file+'.json')).records
const old=read('strokes/paired').filter(r=>['original','controls','fresh','names','final','business','recipients'].includes(r.cohort))
const development=read('hands/development').filter(r=>r.family==='redrawn')
assert.equal(old.length,52)
assert.equal(development.length,18)

async function examples(records) {
  const data=[]
  for(const r of records) {
    const bytes=readFileSync('examples/recognition/'+(r.file??'cursive-styles')+'.pdf')
    assert.equal(r.pdf,digest(bytes))
    const image=await render(bytes,r.page)
    assert.equal(image.sha256,r.png)
    for(const {box} of r.fields) {
      const index=Math.floor((box[1]+box[3]/2)*r.rows.length/r.height)
      // A detached dot was also detected above a line in the development set.
      if(box[3]<20)continue
      const text=r.rows[index]
      assert.match(text,/^[a-z ]+$/)
      data.push({text,page:crop(image,box)})
    }
  }
  return data
}

// Adapt the original stroke templates using forced alignment. A prior retains
// support for rare letters. The classifier receives only a crop at runtime.
function adapt(data) {
  const model=structuredClone(original)
  const lines=data.map(({page,text})=>({text,options:scales.map(k=>describe(page,text.length,k)).filter(Boolean)}))
  for(let step=0;step<7;step++) {
    const groups=Object.fromEntries(Object.keys(original).map(c=>[c,[]]))
    for(const {text,options} of lines) {
      const [best]=options.map(frames=>({frames,fit:align(model,frames,text)}))
        .filter(v=>v.fit).sort((a,b)=>a.fit.cost-b.fit.cost)
      if(!best)continue
      for(const {start,end,char} of best.fit.path)groups[char].push({
        width:end-start,shape:Array.from({length:stations},(_,s)=>sample(best.frames,start,end,s))
      })
    }
    for(const [c,items] of Object.entries(groups)) {
      if(!items.length)continue
      const avg=fn=>items.reduce((n,item)=>n+fn(item),2*fn(original[c]))/(items.length+2)
      model[c]={width:avg(item=>item.width),shape:original[c].shape.map((row,s)=>row.map((_,j)=>avg(item=>item.shape[s][j])))}
    }
  }
  return model
}

// Balanced regularised logistic regression. A letter contributes the same
// weight within a class even if several heights fit the scan.
function fit(samples) {
  const count=samples.reduce((n,s)=>n+s.y,0)
  const model={weights:Array(samples[0].patches[0].length).fill(0),bias:0}
  for(let step=0;step<240;step++) {
    const gradient=model.weights.map(w=>-.001*w)
    let intercept=0
    for(const {y,patches} of samples)for(const x of patches) {
      const p=1/(1+Math.exp(-margin(model,x)))
      const residual=(y-p)/(2*(y?count:samples.length-count)*patches.length)
      for(let i=0;i<x.length;i++)gradient[i]+=residual*x[i]
      intercept+=residual
    }
    for(let i=0;i<gradient.length;i++)model.weights[i]+=gradient[i]*1.5
    model.bias+=1.5*intercept
  }
  return model
}

function train(profile,lines) {
  const samples={ce:[],rnm:[],oa:[]}
  for(const {page,text} of lines) {
    const views=letterViews(page,text,[profile])
    if(!views.length)continue
    for(const [i,char] of [...text].entries())for(const key of Object.keys(samples))if(key.includes(char))
      samples[key].push({y:Number(char===key[0]),patches:views.map(v=>v.patches[i])})
  }
  console.log(lines.length,Object.entries(samples).map(([key,s])=>[key,s.length,s.filter(t=>t.y).length]))
  return Object.fromEntries(Object.entries(samples).map(([key,s])=>[key,fit(s)]))
}
const base=await examples(old)
assert.equal(base.length,260)
const profiles=[adapt(base)],models=[train(profiles[0],base)]
for(const style of new Set(development.map(r=>r.style))) {
  const data=await examples(development.filter(r=>r.style===style))
  assert.equal(data.length,30)
  const profile=adapt(data)
  profiles.push(profile)
  models.push(train(profile,data))
}
const json=JSON.stringify({profiles,models},(_,v)=>typeof v==='number'?+v.toFixed(5):v)
mkdirSync('.local/recognition',{recursive:true})
writeFileSync('.local/recognition/loop-profile.json',json+'\n')
console.log('Letter classifier SHA-256',digest(json))
