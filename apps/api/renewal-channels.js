import { Problem } from './documents.js'

const tools=[
  {name:'renewal_find',description:'Read an authorised renewal fact and its review status.',
    inputSchema:{type:'object',properties:{id:{type:'string'}},required:['id'],additionalProperties:false}},
  {name:'renewal_cite',description:'Open the exact historical passage for a renewal.',
    inputSchema:{type:'object',properties:{id:{type:'string'},version:{type:'integer'},evidenceId:{type:'string'}},
      required:['id','version','evidenceId'],additionalProperties:false}},
  {name:'renewal_batch',description:'Read a bounded list of renewal facts.',
    inputSchema:{type:'object',properties:{ids:{type:'array',items:{type:'string'},maxItems:100}},required:['ids'],additionalProperties:false}}
]
function batch(service,ids) {
  if(!Array.isArray(ids)||ids.length<1||ids.length>100)throw new Problem(400,'Invalid batch.')
  return ids.map(id=>{
    try {return service.read(id)}
    catch(error) {
      if(error instanceof Problem && error.status===404)return {unavailable:true}
      throw error
    }
  })
}
export function rpc(service,message) {
  const {id,method,params}=message??{}
  const error=(code,text)=>({jsonrpc:'2.0',id:id??null,error:{code,message:text}})
  if(message?.jsonrpc!=='2.0' || typeof method!=='string')return error(-32600,'Invalid request')
  if(id===undefined && method==='notifications/initialized')return null
  if(typeof id!=='string' && !Number.isSafeInteger(id))return error(-32600,'Missing request ID')
  const ok=result=>({jsonrpc:'2.0',id,result})
  if(method==='initialize')return ok({protocolVersion:'2025-06-18',capabilities:{tools:{listChanged:false}},
    serverInfo:{name:'contentdesk-renewals',version:'0.1.0'}})
  if(method==='ping')return ok({})
  if(method==='tools/list')return ok({tools})
  if(method!=='tools/call')return error(-32601,'Unknown method')
  const tool=tools.find(t=>t.name===params?.name)
  const input=params?.arguments
  if(!tool||!input||Object.keys(input).length!==tool.inputSchema.required.length ||
    !tool.inputSchema.required.every(k=>Object.hasOwn(input,k)))return error(-32602,'Invalid tool or arguments')
  try {
    const value=tool.name==='renewal_batch'?batch(service,input.ids):
      tool.name==='renewal_cite'?service.cite(input.id,input.version,input.evidenceId):service.read(input.id)
    return ok({content:[{type:'text',text:JSON.stringify(value)}]})
  } catch(e) {
    if(!(e instanceof Problem))throw e
    return ok({isError:true,content:[{type:'text',text:'Agreement unavailable.'}]})
  }
}

export async function renewalRequest({service,req,pathname,params,json,send}) {
  if(pathname==='/mcp') {
    if(req.method!=='POST')throw new Problem(405,'POST required.')
    const result=rpc(service,await json())
    return result?send(result):send('','text/plain',202)
  }
  const ui=pathname.startsWith('/api/renewal-ui/')
  const action=pathname.split('/').at(-1)
  if(req.method==='GET' && action==='fact')return send(service.read(params.get('id')))
  if(req.method!=='POST')throw new Problem(405,'Unsupported operation.')
  const input=await json()
  const {id,question,version,evidenceId,ids}=input??{}
  if(action==='batch')return send(batch(service,ids))
  if(action==='ask')return send(service.ask(id,question))
  if(action==='cite')return send(service.cite(id,version,evidenceId))
  if(ui && req.headers.origin==='http://127.0.0.1:'+req.socket.localPort && req.headers['x-contentdesk']==='review') {
    if(action==='open')return send(service.open(id,version,evidenceId))
    if(['confirm','publish'].includes(action))return send(service.decide(action,input))
  }
  throw new Problem(403,'Only the native review can request this operation.')
}
