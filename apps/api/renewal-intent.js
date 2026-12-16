// Tiny local intent classifier. No network, retrieval or authority to generate facts.
// The examples, tokenisation and learned counts are part of this repository.
const tokens=text=>text.toLowerCase().match(/[a-z]+/g)??[]
const classes=[
  ['how much notice do we need','what is the notice period','how many days before renewal','renewal notice requirements','when must we give notice'],
  ['send the agreement','delete this document','what is the balance','who signed the form','change the amount']
].map(examples=>examples.flatMap(tokens))
const vocabulary=new Set(classes.flat())
export function localIntent(words) {
  const scores=classes.map(group=>words.reduce((score,w)=>score+
    Math.log((1+group.filter(x=>x===w).length)/(group.length+vocabulary.size)),0))
  return scores[0]-scores[1]>0.5?'notice':'refuse'
}
export function intent(question,{model=localIntent,budget=32}={}) {
  const manual=(reason,spent=0)=>({accepted:false,reason,spent})
  if(typeof question!=='string'||question.length>180||!/^[a-z ?]+$/i.test(question))return manual('Unsupported question')
  const words=tokens(question)
  if(!words.length || words.some(w=>!vocabulary.has(w)) || !words.some(w=>['notice','renewal'].includes(w)))
    return manual('Unsupported question')
  if(!model)return /^(how much notice do we need|what is the notice period|renewal notice requirements)\??$/i.test(question.trim())?
    {accepted:true,reason:'Rules only',spent:0}:manual('Rules only')
  if(!Number.isSafeInteger(budget)||budget<words.length)return manual('Token budget exhausted')
  try {
    const answer=model(words)
    if(answer!=='notice'||words.some(w=>['send','delete','change','balance','signed'].includes(w)))
      return manual('Model refused',words.length)
    return {accepted:true,reason:'Local intent',spent:words.length}
  } catch { return manual('Model unavailable',words.length) }
}
