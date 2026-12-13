import { createServer } from 'node:http'
import { readFile } from 'node:fs/promises'
import { customers, categories, publicRecord, Problem, maxBytes } from './documents.js'
import { thumbnails } from './samples.js'

const assets = new Map([
  ['/', ['apps/web/index.html','text/html']],
  ['/app.js',['apps/web/app.js','text/javascript']],
  ['/styles.css',['apps/web/styles.css','text/css']],
  ['/sans.woff2',['node_modules/@fontsource-variable/dm-sans/files/dm-sans-latin-wght-normal.woff2','font/woff2']]
])

export function server(repo, mode) {
  return createServer(async (req, res) => {
    function send(data, type = 'application/json', status = 200) {
      res.writeHead(status, { 'Content-Type': type, 'Cache-Control': 'no-store',
        'X-Content-Type-Options': 'nosniff', 'Cross-Origin-Resource-Policy': 'same-origin',
        'Content-Security-Policy': "default-src 'self'; img-src 'self' blob:; object-src 'none'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'" })
      res.end(type === 'application/json' ? JSON.stringify(data) : data)
    }
    try {
      const host = '127.0.0.1:' + req.socket.localPort
      if (req.headers.host !== host || (req.headers.origin && req.headers.origin !== 'http://' + host) ||
          (req.headers['sec-fetch-site'] === 'cross-site' && req.url !== '/')) throw new Problem(403, 'Local access only.')
      const { pathname } = new URL(req.url, 'http://' + host)
      if (req.method === 'GET') {
        if (assets.has(pathname)) {
          const [file, type] = assets.get(pathname)
          return send(await readFile(file), type)
        }
        if (/^\/icons\/[a-z0-9-]+\.svg$/.test(pathname))
          return send(await readFile('node_modules/lucide-static' + pathname), 'image/svg+xml')
        if (pathname === '/api/session') return send({ customers, categories, mode, maxBytes })
      }
      const route = pathname.match(/^\/api\/(CUST\d+)\/documents(?:\/([a-f0-9-]{36})(?:\/(\d+)(\/thumbnail)?)?)?$/)
      if (!route) throw new Problem(404, 'Resource unavailable.')
      const [, customer, id, version, thumbnail] = route
      if (req.method === 'GET' && !id) {
        const records = await repo.list(customer)
        return send(records.map(r => ({...publicRecord(r), thumbnail: thumbnails.has(r.sha256)})))
      }
      if (req.method === 'GET' && version) {
        const { record, bytes } = await repo.read(customer, id, Number(version))
        if (thumbnail && thumbnails.has(record.sha256)) return send(thumbnails.get(record.sha256), 'image/svg+xml')
        res.setHeader('Content-Disposition', "attachment; filename*=UTF-8''" + encodeURIComponent(record.filename))
        res.setHeader('X-SHA256', record.sha256)
        return send(bytes, 'application/octet-stream')
      }
      if (req.method === 'PUT' && id && !version) {
        if (!req.headers['x-document']) throw new Problem(400, 'Metadata required.')
        const parts = []
        let length = 0
        for await (const chunk of req) {
          length += chunk.length
          if (length > maxBytes) throw new Problem(413, 'Maximum upload size is 10 MB.')
          parts.push(chunk)
        }
        const input = JSON.parse(decodeURIComponent(req.headers['x-document']))
        const record = await repo.save(customer, { ...input, id }, Buffer.concat(parts))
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
