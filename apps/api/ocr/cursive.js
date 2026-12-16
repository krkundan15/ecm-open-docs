// Alphabet for rescoring only. The original PP-OCR output retains its full alphabet.
export const symbols=['',...'abcdefghijklmnopqrstuvwxyz ']
export const decoder='ctc-english-1'
export const secondScale=1.3

// Each state alternates between a blank and a label. Sum over CTC paths, allowing
// a skip only between different labels. Scale each frame to avoid underflow.
export function logLikelihood(frames,text) {
  const ids=[0]
  for(const char of text) {
    const id=symbols.indexOf(char)
    if(id<1)return -Infinity
    ids.push(id,0)
  }
  let prior=new Float64Array(ids.length),next=new Float64Array(ids.length),score=0
  prior[0]=1
  for(const frame of frames) {
    let peak=0
    for(let i=0;i<ids.length;i++) {
      let paths=prior[i]
      if(i>0)paths+=prior[i-1]
      if(i>1 && ids[i] && ids[i]!==ids[i-2])paths+=prior[i-2]
      next[i]=paths*frame[ids[i]]
      peak=Math.max(peak,next[i])
    }
    if(!(peak>0))return -Infinity
    for(let i=0;i<ids.length;i++)next[i]/=peak
    score+=Math.log(peak)
    const swap=prior
    prior=next
    next=swap
  }
  return score+Math.log(prior.at(-1)+(prior.at(-2)??0))
}

export function englishVocabulary(list) {
  const known=new Set(),common=new Set()
  for(const dialect of ['english','english/australian','english/british','english/american','english/canadian']) {
    for(const word of list[dialect])known.add(word)
    for(const level of [10,20,35,40,50])
      for(const word of list[dialect+'/'+level])common.add(word)
  }
  return {known,common}
}

function substitutions(word,common) {
  const options=[]
  for(let i=0;i<word.length;i++)for(let code=97;code<=122;code++) {
    const candidate=word.slice(0,i)+String.fromCharCode(code)+word.slice(i+1)
    if(candidate!==word && common.has(candidate))options.push(candidate)
  }
  return options
}

// Only propose an edit to an unrecognised lowercase word in running English.
// No replacements for known words, solitary identifiers, symbols, digits or capitals.
export function candidates(text,second,{known,common}) {
  if(text===second || text.length>96 || !/^[a-z]+(?: [a-z]+)+$/.test(text))return []
  const words=text.split(' ')
  if(!words.some(w=>common.has(w)))return []
  const choices=[]
  for(const [index,word] of words.entries()) {
    if(word.length<4 || word.length>22 || known.has(word))continue
    const options=substitutions(word,common)
    if(options.length)choices.push({index,word,options})
  }
  return choices.length<=2?choices:[]
}

export function rescore(text,choices,views) {
  const unchanged={value:text,edits:[]}
  if(views.length!==2 || !choices.length)return unchanged
  const original=views.map(frames=>logLikelihood(frames,text))
  if(!original.every(Number.isFinite))return unchanged
  const words=text.split(' '),edits=[]
  for(const {index,word,options} of choices) {
    const ranked=options.map(candidate=>{
      const trial=text.split(' ')
      trial[index]=candidate
      const deltas=views.map((frames,i)=>logLikelihood(frames,trial.join(' '))-original[i])
      return {candidate,deltas,mean:(deltas[0]+deltas[1])/2}
    }).sort((a,b)=>b.mean-a.mean)
    const top=ranked[0]
    // Require visible support in both views and a 4:1 margin over any rival word.
    if(!top || top.deltas.some(d=>d<Math.log(.001)) || top.mean<Math.log(.0025) ||
        (ranked[1] && top.mean-ranked[1].mean<Math.log(4)))continue
    words[index]=top.candidate
    edits.push({index,from:word,to:top.candidate,logRatios:top.deltas.map(n=>+n.toFixed(4))})
  }
  const value=words.join(' ')
  // Separately supported substitutions must also fit together in both views.
  if(edits.length>1 && views.some((frames,i)=>
    logLikelihood(frames,value)-original[i]<edits.length*Math.log(.001)))return unchanged
  return {value,edits}
}
