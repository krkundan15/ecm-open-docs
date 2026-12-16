import { DatabaseSync } from 'node:sqlite'
import { digest, publicRecord } from './documents.js'
import { render } from './statements.js'

function check(ok) {
  if (!ok) throw Error('Source integrity check failed.')
}
const identifier = value => typeof value === 'string' && /^[a-zA-Z0-9_-]{1,100}$/.test(value)
const fileRef = (id,v) => 'files/'+id+'/'+v

// Trusted operator adapter for a frozen Phase 2 source and a synthetic share feed.
// Paths, scope and grants come from the service. Never accept a database path from the UI.
export function inventory(path,{tenant,customer,groupsFor,shares=[]}) {
  check(identifier(tenant) && identifier(customer))
  const scope = tenant+'#'+customer
  const db = new DatabaseSync(path,{readOnly:true})
  const records = []
  try {
    db.exec('BEGIN')
    const rows = table => db.prepare('SELECT * FROM '+table+' WHERE pk=?').all(scope)
    const policy = db.prepare('SELECT class,held FROM preservation WHERE pk=? AND id=?')
    function add(kind,ref,version,receiptId,bytes,meta,links=[],preserveId) {
      const rule = preserveId && policy.get(scope,preserveId)
      const groups = groupsFor({scope,kind,ref,version})
      check(Array.isArray(groups) && groups.every(identifier))
      records.push({kind,ref,version,receiptId,meta,links,groups:[...new Set(groups)].sort(),
        held:rule?.held===1,retention:rule?.class ?? 'standard',
        size:bytes.length,sha256:digest(bytes),data:bytes.toString('base64')})
    }
    for (const row of rows('revisions')) {
      const r = JSON.parse(row.metadata)
      const bytes = Buffer.from(row.content)
      check(r.pk===scope && row.sk===r.sk && row.sk===r.id+'#'+String(r.version).padStart(10,'0') &&
        r.size===bytes.length && digest(bytes)===r.sha256)
      add('files',fileRef(r.id,r.version),r.version,r.receiptId,bytes,publicRecord(r),[],r.id)
    }
    for (const row of rows('agreement_releases')) {
      const r = JSON.parse(row.payload)
      check(row.seal===digest(row.payload) && r.pk===scope && r.id===row.id && r.major===row.major)
      const links = r.parts.map(part=>({ref:fileRef(part.id,part.version),receiptId:part.receiptId,sha256:part.sha256}))
      add('agreements','agreements/'+r.id+'/'+r.major,r.major,r.receiptId,Buffer.from(r.body),
        {title:r.title,folder:r.folder,seal:row.seal},links,r.id)
    }
    const index = rows('statement_index')
    let found = 0
    for (const row of rows('report_generations')) {
      const run = JSON.parse(row.source)
      check(digest(row.source)===row.seal && run.pk===scope && row.report===run.report &&
        row.generation===run.generation && row.month===run.month && !row.expired)
      let count = 0, cents = 0
      for (const [position,member] of run.members.entries()) {
        const {statement,account} = member
        const entry = index.find(i=>i.report===row.report && i.month===row.month &&
          i.generation===row.generation && i.account===account)
        const pages = render(run,member)
        check(entry?.statement===statement && entry.position===position &&
          digest(pages.join('\f'))===entry.sha256 && member.pages.reduce((sum,p)=>sum+p.cents,0)===member.cents)
        found++
        cents += member.cents
        const prefix = ['statements',row.report,row.month,row.generation,statement].join('/')
        pages.forEach((text,i)=>{
          check(member.pages[i].number===i+1)
          count++
          add('statements',prefix+'/'+(i+1),row.generation,row.receipt,Buffer.from(text),
            {statement,account,page:i+1,pages:pages.length,cents:member.pages[i].cents,
              resources:run.resources,memberHash:entry.sha256,seal:row.seal},[],entry.holdId)
        })
      }
      check(count===run.pageCount && cents===run.totalCents)
    }
    check(found===index.length)
    for (const s of shares) {
      check(s.scope===scope && identifier(s.id) && Buffer.isBuffer(s.bytes))
      add('shares','shares/'+s.id+'/'+s.version,s.version,s.receiptId,s.bytes,{filename:s.filename})
    }
    db.exec('COMMIT')
    return {scope,records:records.sort((a,b)=>a.ref<b.ref ? -1 : a.ref>b.ref ? 1 : 0)}
  } finally { db.close() }
}
