import original from './pen-profile.json' with {type:'json'}
import {align,describe,sample,stations} from './pen.js'

// Hide the distinction before aligning. Labels cannot determine the estimated
// width or starting position. The alternate hands also compete on r and o.
export const scales=[.9,1,1.1,1.22,1.35]
export function letterViews(page,text,profiles=[original]) {
  if(text.length>64 || !/^[a-z ]+$/.test(text) || !/[ceamnro]/.test(text))return []
  const views=[]
  for(const scale of scales) {
    const frames=describe(page,text.length,scale)
    if(!frames)return []
    for(const [id,profile] of profiles.entries()) {
      const masked=text.replaceAll('c','e').replace(/[mr]/g,'n').replaceAll('o','a')
      const fit=align(profile,frames,masked,{e:'ec',n:'nrm',a:'ao'})
      if(!fit)continue
      const cost=fit.cost/masked.length
      if(cost>2.3)continue
      views.push({id,scale,cost,frames,fit,masked})
    }
  }
  views.sort((a,b)=>a.cost-b.cost)
  return views.filter(v=>v.id===views[0].id && v.cost<=views[0].cost+.45)
    .map(({scale,cost,id,fit,frames,masked})=>{
      const patches=fit.path.map(({start,end},i)=>{
        if(!'ena'.includes(masked[i]))return null
        const features=[]
        for(let s=0;s<stations;s++)features.push(...sample(frames,start,end,s))
        features.push((end-start)/10)
        return features
      })
      return {id,scale,cost,patches}
    })
}

export function margin({weights,bias},features) {
  let z=bias
  for(let i=0;i<features.length;i++)z+=weights[i]*features[i]
  return z
}
