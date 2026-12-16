import { check } from './objects.js'

const targets=Object.freeze({A:7000000000,B:10000000000})
export function planFor(id,extended=false) {
  check(Object.hasOwn(targets,id)&&typeof extended==='boolean','Invalid campaign')
  const target=targets[id]
  const documents=extended?(id==='A'?1000000:1250000):(id==='A'?1600:2400)
  const occupancy=70000000
  return {id,documents,physicalShards:4,target,projection:{
    documentsPerCell:100000000,occupancy:0.7,plannedCells:Math.ceil(target/occupancy),
    retainedPB:target*2400000/1e15,importsPerSecond:Math.ceil(target/(180*86400*.7)),
    payloadGbps:target*2400000*8/(180*86400*.7*1e9),costUSD:null},
    gate:id==='A'?'OPEN':'DEFERRED',qualified:false,localOnly:true,
    required:id==='A'?['Gate 8 closure','Approved volume and funding','Measured envelope and independent review']:
      ['Close 9A findings','Fresh funding and approval','Separate ten-billion qualification']}
}
export function locate(id,number) {
  check(Object.hasOwn(targets,id)&&Number.isSafeInteger(number)&&number>=1&&number<=targets[id],'Outside address range')
  const slot=Math.floor((number-1)/70000000)
  return {slot,offset:number-slot*70000000}
}
export function routing(id) {
  const {target,projection}=planFor(id)
  let checked=0,previous=0
  for(let i=0;i<projection.plannedCells;i++) {
    const start=previous+1,end=Math.min(start+69999999,target)
    for(const n of [start,end]) {
      const {slot,offset}=locate(id,n)
      check(slot===i&&offset>=1&&offset<=70000000&&slot*70000000+offset===n,'Routing overlap')
      checked++
    }
    previous=end
  }
  check(previous===target,'Routing gap')
  return {boundaryProbes:checked,slots:projection.plannedCells,modelOnly:true}
}
