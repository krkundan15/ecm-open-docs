import { randomUUID } from 'node:crypto'
import { digest, Problem } from './documents.js'
import { statementArchive } from './statements.js'

const requireInput = condition => {
  if (!condition) throw new Problem(400, 'Invalid agreement or working copy.')
}
const conflict = () => { throw new Problem(409, 'Checkout or revision changed. Reload the agreement.') }
const integrity = () => { throw new Problem(422, 'Agreement verification failed.') }
const identifier = s => typeof s === 'string' && /^[A-Za-z0-9_-]{1,80}$/.test(s)
const positive = n => Number.isSafeInteger(n) && n > 0
const text = (s, limit) => typeof s === 'string' && s.isWellFormed() && s.trim() && s.length <= limit

// Opt-in SQLite laboratory. The browser and AWS adapter do not expose these tables.
export function localWorkflows(db, transaction, audit) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS agreement_drafts (
      pk TEXT, id TEXT, actor TEXT NOT NULL, token TEXT NOT NULL, base INTEGER NOT NULL,
      minor INTEGER NOT NULL, draft TEXT, checksum TEXT, PRIMARY KEY(pk,id)
    );
    CREATE TABLE IF NOT EXISTS agreement_releases (
      pk TEXT, id TEXT, major INTEGER, actor TEXT NOT NULL, token TEXT NOT NULL,
      payload TEXT NOT NULL, seal TEXT NOT NULL, PRIMARY KEY(pk,id,major), UNIQUE(pk,id,token)
    );
  `)
  const draft = db.prepare('SELECT * FROM agreement_drafts WHERE pk=? AND id=?')
  const head = db.prepare('SELECT * FROM agreement_releases WHERE pk=? AND id=? ORDER BY major DESC LIMIT 1')
  const exact = db.prepare('SELECT * FROM agreement_releases WHERE pk=? AND id=? AND major=?')
  const held = db.prepare('SELECT held FROM preservation WHERE pk=? AND id=?')
  const clear = db.prepare('DELETE FROM agreement_drafts WHERE pk=? AND id=?')
  const archive = statementArchive(db, transaction, audit)
  return service => {
    const { actor, partition, event, read, inspect } = service
    function scope(customer, id, action, major, folder) {
      requireInput(identifier(id))
      return partition(customer, action, id, major, { kind:'agreement', folder })
    }
    function log(pk, action, id, version, details = {}) {
      audit(pk, { ...event(action, { id, version }), ...details })
    }
    function verify(customer, pk, row) {
      if (!row) throw new Problem(404, 'Agreement unavailable.')
      if (digest(row.payload) !== row.seal) integrity()
      const item = JSON.parse(row.payload)
      if (item.pk !== pk || item.id !== row.id || item.major !== row.major) integrity()
      scope(customer, item.id, 'read', item.major, item.folder)
      for (const ref of item.parts) partition(customer, 'read', ref.id, ref.version)
      return item
    }
    function own(customer, id, cursor) {
      const pk = scope(customer, id, 'write')
      const row = draft.get(pk, id)
      if (!row || row.actor !== actor || row.token !== cursor?.token || row.minor !== cursor.minor) conflict()
      if (row.base) verify(customer, pk, exact.get(pk, id, row.base))
      return row
    }
    function checkout(customer, id, base) {
      requireInput(base === 0 || positive(base))
      return transaction(() => {
        const pk = scope(customer, id, 'write', base + 1)
        const latest = head.get(pk, id)
        if (latest) verify(customer, pk, latest)
        if ((latest?.major ?? 0) !== base || draft.get(pk, id)) conflict()
        const token = randomUUID()
        db.prepare('INSERT INTO agreement_drafts VALUES(?,?,?,?,?,0,NULL,NULL)').run(pk,id,actor,token,base)
        log(pk, 'agreement-checkout', id, base)
        return { token, base, minor:0 }
      })
    }
    function cancel(customer, id, cursor) {
      transaction(() => {
        const row = own(customer,id,cursor)
        clear.run(row.pk,id)
        log(row.pk, 'agreement-cancelled', id, row.base)
      })
    }
    async function pin(customer, refs, compare = false) {
      const pins = []
      for (const ref of refs) {
        const { record } = await read(customer, ref.id, ref.version)
        if (compare && (record.sha256 !== ref.sha256 || record.receiptId !== ref.receiptId)) integrity()
        pins.push({ id:record.id, version:record.version, sha256:record.sha256, receiptId:record.receiptId })
      }
      return pins
    }
    function checkDraft(customer, row, value) {
      scope(customer, row.id, 'write', row.base + 1, value.folder)
      scope(customer, row.id, 'read', row.base + 1, value.folder)
      for (const ref of value.parts) partition(customer,'read',ref.id,ref.version)
      if (row.base && held.get(row.pk, row.id)?.held &&
          verify(customer, row.pk, exact.get(row.pk,row.id,row.base)).folder !== value.folder)
        throw new Problem(409, 'A held agreement cannot be refiled.')
    }
    function draftDigest(row, minor, payload) {
      return digest(JSON.stringify([row.pk,row.id,row.actor,row.base,row.token,minor,payload]))
    }
    function decodeDraft(row) {
      if (draftDigest(row,row.minor,row.draft) !== row.checksum) integrity()
      return JSON.parse(row.draft)
    }
    async function edit(customer, id, cursor, input) {
      cursor = { ...cursor }
      own(customer,id,cursor)
      const { title, folder, body, parts = [] } = input ?? {}
      requireInput(text(title,120) && identifier(folder) && text(body,65536) && Array.isArray(parts) &&
        parts.length <= 16 && parts.every(p => typeof p?.id === 'string' && positive(p.version)) &&
        new Set(parts.map(p => p.id)).size === parts.length)
      const requested = parts.map(({ id, version }) => ({ id, version }))
      if (await inspect(Buffer.from(body),'agreement.txt') !== true)
        throw new Problem(422,'Working copy rejected by inspection.')
      const value = { title, folder, body, parts:await pin(customer,requested) }
      return transaction(() => {
        const row = own(customer,id,cursor)
        checkDraft(customer,row,value)
        const payload = JSON.stringify(value)
        db.prepare('UPDATE agreement_drafts SET minor=minor+1, draft=?, checksum=? WHERE pk=? AND id=?')
          .run(payload, draftDigest(row,row.minor+1,payload), row.pk,id)
        log(row.pk,'agreement-edited',id,row.base,{ minor:row.minor+1 })
        return { token:row.token, base:row.base, minor:row.minor+1 }
      })
    }
    function workingCopy(customer, id, cursor) {
      const row = own(customer,id,cursor)
      if (!row.draft) return null
      const value = decodeDraft(row)
      checkDraft(customer,row,value)
      return value
    }
    async function release(customer, id, cursor) {
      cursor = { ...cursor }
      const row = own(customer,id,cursor)
      if (!row.draft) conflict()
      const value = decodeDraft(row)
      await pin(customer, value.parts, true)
      return transaction(() => {
        const current = own(customer,id,cursor)
        if (current.draft !== row.draft || current.checksum !== row.checksum ||
            (head.get(row.pk,id)?.major ?? 0) !== row.base) conflict()
        checkDraft(customer,current,value)
        const major = row.base + 1
        scope(customer,id,'release',major,value.folder)
        const receiptId = randomUUID()
        const payload = JSON.stringify({ pk:row.pk, id, major, receiptId, ...value })
        const sha256 = digest(payload)
        db.prepare('INSERT INTO agreement_releases VALUES(?,?,?,?,?,?,?)')
          .run(row.pk,id,major,actor,row.token,payload,sha256)
        clear.run(row.pk,id)
        log(row.pk,'agreement-released',id,major,{ receiptId,sha256,minor:row.minor })
        return { id, major, receiptId, sha256 }
      })
    }
    async function agreement(customer, id, major) {
      requireInput(major === undefined || positive(major))
      const pk = scope(customer,id,'read',major)
      const row = major === undefined ? head.get(pk,id) : exact.get(pk,id,major)
      const value = verify(customer, pk, row)
      await pin(customer, value.parts, true)
      return transaction(() => {
        const { pk:privateScope, ...result } = verify(customer,pk,row)
        log(pk,'agreement-read',id,row.major,{ receiptId:result.receiptId })
        return { ...result, sha256:row.seal }
      })
    }
    return { checkout, cancel, edit, workingCopy, release, agreement, ...archive(service) }
  }
}
