import { Problem } from './documents.js'

const conflict = () => new Problem(409, 'Operation, bytes or offset conflict.')
const keys = s => [s.pk, s.actor, s.operationId]

// Retain a small completion record even after clearing the temporary bytes.
// An abandoned operation is tombstoned so a delayed retry cannot rebind it.
export function uploadStore(db, transaction, clock) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS uploads (
      pk TEXT NOT NULL, actor TEXT NOT NULL, operation TEXT NOT NULL,
      metadata TEXT NOT NULL, content BLOB NOT NULL, touched INTEGER NOT NULL,
      version INTEGER, receipt TEXT, PRIMARY KEY(pk, actor, operation)
    );
    CREATE INDEX IF NOT EXISTS upload_age ON uploads(pk,touched) WHERE version IS NULL;
  `)
  const where = ' WHERE pk=? AND actor=? AND operation=?'
  const lookup = db.prepare('SELECT metadata, length(content) AS n, version, receipt FROM uploads' + where)
  const insert = db.prepare("INSERT INTO uploads VALUES (?,?,?,?,X'',?,NULL,NULL)")
  const get = db.prepare('SELECT content FROM uploads' + where)
  const update = db.prepare('UPDATE uploads SET content=?, touched=?' + where)
  const finish = db.prepare("UPDATE uploads SET content=X'', version=?, receipt=?" + where)
  function find(scope) {
    const row = lookup.get(...keys(scope))
    if (!row || row.version === -1) return null
    const metadata = JSON.parse(row.metadata)
    const progress = { offset: row.version ? metadata.size : row.n, size: metadata.size, version: row.version }
    return { metadata, progress, receipt: row.receipt }
  }
  function bytes(scope) {
    const row = get.get(...keys(scope))
    if (!row) throw conflict()
    return Buffer.from(row.content)
  }
  function completeWithinTransaction(scope, record) {
    const state = find(scope)
    if (!state) throw conflict()
    const { metadata: m, progress } = state
    if (record.pk !== scope.pk || record.id !== m.id || record.sha256 !== m.sha256 ||
        record.size !== m.size || ![m.base, m.base + 1].includes(record.version) ||
        progress.offset !== m.size || (progress.version &&
          (progress.version !== record.version || state.receipt !== (record.receiptId ?? null)))) throw conflict()
    if (!progress.version) finish.run(record.version, record.receiptId ?? null, ...keys(scope))
  }
  return {
    find, bytes, completeWithinTransaction,
    complete: (scope, record) => transaction(() => completeWithinTransaction(scope, record)),
    start: (scope, metadata) => transaction(() => {
      const encoded = JSON.stringify(metadata)
      const row = lookup.get(...keys(scope))
      if (!row) insert.run(...keys(scope), encoded, clock())
      else if (row.version === -1 || row.metadata !== encoded) throw conflict()
      return find(scope).progress
    }),
    append: (scope, offset, chunk) => transaction(() => {
      const state = find(scope)
      if (!state || state.progress.version) throw conflict()
      const current = bytes(scope)
      const end = offset + chunk.length
      if (offset > current.length || end > state.metadata.size) throw conflict()
      if (offset < current.length) {
        if (!current.subarray(offset, end).equals(chunk)) throw conflict()
      } else {
        update.run(Buffer.concat([current, chunk]), clock(), ...keys(scope))
      }
      return find(scope).progress
    })
  }
}
