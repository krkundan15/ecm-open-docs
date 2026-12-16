import { createServer } from 'node:http'
import { readFile } from 'node:fs/promises'
import { categories, publicRecord, Problem, maxBytes, chunkBytes } from './documents.js'
import { thumbnails } from './samples.js'
import { renewalRequest } from './renewal-channels.js'

const assets = new Map([
  ['/', ['apps/web/index.html','text/html']],
  ['/app.js',['apps/web/app.js','text/javascript']],
  ['/admin',['apps/web/admin.html','text/html']],
  ['/admin.js',['apps/web/admin.js','text/javascript']],
  ['/review',['apps/web/evidence.html','text/html']],
  ['/evidence.js',['apps/web/evidence.js','text/javascript']],
  ['/scan',['apps/web/scan.html','text/html']],
  ['/scan.js',['apps/web/scan.js','text/javascript']],
  ['/scan.css',['apps/web/scan.css','text/css']],
  ['/desk.css',['apps/web/desk.css','text/css']],
  ['/renewals',['apps/web/renewals.html','text/html']],
  ['/renewals.js',['apps/web/renewals.js','text/javascript']],
  ['/styles.css',['apps/web/styles.css','text/css']],
  ['/sans.woff2',['node_modules/@fontsource-variable/dm-sans/files/dm-sans-latin-wght-normal.woff2','font/woff2']]
])

function metadata(req) {
  if (!req.headers['x-document']) throw new Problem(400, 'Metadata required.')
  const input = JSON.parse(decodeURIComponent(req.headers['x-document']))
  if (!input || typeof input !== 'object' || Array.isArray(input)) throw new Problem(400, 'Invalid metadata.')
  return input
}

async function body(req, limit) {
  const parts = []
  let length = 0
  for await (const chunk of req) {
    length += chunk.length
    if (length > limit) throw new Problem(413, 'Upload exceeds the size limit.')
    parts.push(chunk)
  }
  return Buffer.concat(parts)
}

export function server(source, mode, features) {
  return createServer(async (req, res) => {
    let finish
    function send(data, type = 'application/json', status = 200) {
      const observe=finish
      finish=undefined
      observe?.(status,Buffer.isBuffer(data)?data.length:0)
      res.writeHead(status, { 'Content-Type': type, 'Cache-Control': 'no-store',
        'X-Content-Type-Options': 'nosniff', 'Cross-Origin-Resource-Policy': 'same-origin',
        'Content-Security-Policy': "default-src 'self'; img-src 'self' blob:; object-src 'none'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'" })
      res.end(type === 'application/json' ? JSON.stringify(data) : data)
    }
    try {
      const host = '127.0.0.1:' + req.socket.localPort
      if (req.headers.host !== host || (req.headers.origin && req.headers.origin !== 'http://' + host) ||
          (req.headers['sec-fetch-site'] === 'cross-site' && req.url !== '/')) throw new Problem(403, 'Local access only.')
      const { pathname, searchParams } = new URL(req.url, 'http://' + host)
      if (req.method === 'GET') {
        if (assets.has(pathname)) {
          const [file, type] = assets.get(pathname)
          return send(await readFile(file), type)
        }
        if (/^\/icons\/[a-z0-9-]+\.svg$/.test(pathname))
          return send(await readFile('node_modules/lucide-static' + pathname), 'image/svg+xml')
      }
      const json=async()=>JSON.parse((await body(req,4096)).toString())
      if (features && pathname.startsWith('/api/admin/')) {
        const action=pathname.slice('/api/admin/'.length)
        if (req.method==='POST' && action==='rehearse')return send(await features.admin.rehearse(req.headers.authorization))
        if (req.method==='POST' && action==='capacity')return send(await features.admin.rehearse(req.headers.authorization,'capacity'))
        if (req.method==='POST' && action==='readiness')return send(await features.admin.rehearse(req.headers.authorization,'readiness'))
        if (req.method==='POST' && ['campaignA','campaignB','noticeProof','dataset','withdrawal','evaluation'].includes(action))
          return send(await features.admin.rehearse(req.headers.authorization,action))
        if (req.method==='POST' && action==='login') return send(features.admin.login((await json())?.code))
        if (req.method==='GET' && action==='overview')
          return send(features.admin.access(req.headers.authorization,action))
        if (req.method==='POST' && ['decision','logout','delegate','revoke'].includes(action))
          return send(features.admin.access(req.headers.authorization,action,action==='decision'?await json():{}))
        throw new Problem(404,'Unknown administration route.')
      }
      finish=features?.admin.timer(req.method,pathname,res)
      if(pathname==='/mcp')features?.admin.client(req.headers.authorization)
      if(features?.renewal && pathname!=='/mcp' && req.headers.authorization && typeof source!=='function')
        throw new Problem(403,'Wrong credential audience.')
      const repo = typeof source === 'function' ? source(pathname==='/mcp'?undefined:req.headers.authorization) : source
      if(features?.renewal && (pathname==='/mcp'||/^\/api\/renewal(?:-ui)?\/[a-z]+$/.test(pathname))) {
        return await renewalRequest({service:features.renewal.bind(repo),req,pathname,params:searchParams,json,send})
      }
      if (features?.evidence && pathname.startsWith('/api/evidence')) {
        const index=name=>{
          const values=searchParams.getAll(name)
          if(!values.length) return undefined
          if(values.length!==1 || !/^[1-9]\d*$/.test(values[0])) throw new Problem(400,'Invalid citation.')
          return Number(values[0])
        }
        const ref={version:index('version'),page:index('page'),layer:index('layer')}
        const scan=pathname.match(/^\/api\/evidence\/scans\/(CUST\d+)\/([a-f0-9-]{36})(?:\/(run|note))?$/)
        if(features.scan && scan) {
          const [,customer,id,action]=scan
          const address={...ref,customer,id}
          if(!action && req.method==='GET')return send(await features.scan.open(repo,address))
          if(action && req.method==='POST')
            return send(await features.scan.open(repo,address,action==='run'?'recognise':'annotate',await json()))
          throw new Problem(405,'Unsupported operation.')
        }
        if(pathname==='/api/evidence' && req.method==='GET') return send(await features.evidence.open(repo,ref))
        if(pathname==='/api/evidence/run' && req.method==='POST') return send(await features.evidence.open(repo,ref,'recognise'))
        if(pathname==='/api/evidence/note' && req.method==='POST') return send(await features.evidence.open(repo,ref,'annotate',await json()))
        throw new Problem(404,'Unknown evidence route.')
      }
      if (req.method === 'GET' && pathname === '/api/session')
        return send({ customers: repo.directory(), categories, mode, maxBytes, chunkBytes: repo.resumable ? chunkBytes : null,
          ...(features && {adminLogin:true,review:!!features.evidence,renewal:!!features.renewal}) })
      const upload = pathname.match(/^\/api\/(CUST\d+)\/documents\/([a-f0-9-]{36})\/uploads\/([a-f0-9-]{36})(\/commit)?$/)
      if (upload) {
        const [, customer, id, operation, commit] = upload
        const run = (...args) => repo.upload(customer, id, operation, ...args)
        if (commit && req.method === 'POST') return send(publicRecord(await run('finish')))
        if (!commit && req.method === 'POST') return send(await run('start', metadata(req)))
        if (!commit && req.method === 'GET') return send(await run('status'))
        if (!commit && req.method === 'PUT') {
          const offsets = searchParams.getAll('offset')
          if (offsets.length !== 1 || !/^(0|[1-9]\d*)$/.test(offsets[0])) throw new Problem(400, 'Invalid offset.')
          return send(await run('append', await body(req, chunkBytes), Number(offsets[0])))
        }
        throw new Problem(405, 'Unsupported operation.')
      }
      const route = pathname.match(/^\/api\/(CUST\d+)\/documents(?:\/([a-f0-9-]{36})(?:\/(\d+)(\/(?:thumbnail|metadata))?)?)?$/)
      if (!route) throw new Problem(404, 'Resource unavailable.')
      const [, customer, id, version, thumbnail] = route
      if (req.method === 'GET' && !id) {
        const records = await repo.list(customer)
        return send(records.map(r => ({...publicRecord(r), thumbnail: thumbnails.has(r.sha256)})))
      }
      if (req.method === 'GET' && id && !version) {
        const number = name => {
          const values = searchParams.getAll(name)
          if (!values.length) return undefined
          if (values.length !== 1 || !/^[1-9]\d*$/.test(values[0])) throw new Problem(400, 'Invalid history page.')
          return Number(values[0])
        }
        const page = await repo.history(customer, id, number('before'), number('limit'))
        return send({ records: page.records.map(publicRecord), before: page.before })
      }
      if (req.method === 'GET' && version) {
        const { record, bytes } = await repo.read(customer, id, Number(version))
        if (thumbnail==='/metadata')return send(publicRecord(record))
        if (thumbnail && thumbnails.has(record.sha256)) return send(thumbnails.get(record.sha256), 'image/svg+xml')
        res.setHeader('Content-Disposition', "attachment; filename*=UTF-8''" + encodeURIComponent(record.filename))
        res.setHeader('X-SHA256', record.sha256)
        return send(bytes, 'application/octet-stream')
      }
      if (req.method === 'PUT' && id && !version) {
        const record = await repo.save(customer, { ...metadata(req), id }, await body(req, maxBytes))
        return send(publicRecord(record))
      }
      throw new Problem(405, 'Unsupported operation.')
    } catch (error) {
      if (error instanceof Problem) return send({ error: error.message }, undefined, error.status)
      if (error instanceof SyntaxError || error instanceof URIError) return send({ error: 'Invalid request.' }, undefined, 400)
      console.error(error.name, error.code ?? error.$metadata?.httpStatusCode ?? '')
      send({ error: 'Unable to access storage. Check the server and retry.' }, undefined, 500)
    }
  })
}
