import { DatabaseSync, backup } from 'node:sqlite'
import { digest, Problem } from './documents.js'
import { uploadStore } from './uploads.js'
import { maintenance } from './maintenance.js'
import { localWorkflows } from './phase2.js'

export function sqlite(path, { clock = Date.now, phase2 = false } = {}) {
  const db = new DatabaseSync(path)
  db.exec('PRAGMA busy_timeout=5000; CREATE TABLE IF NOT EXISTS revisions (pk TEXT, sk TEXT, metadata TEXT, content BLOB, PRIMARY KEY(pk,sk))')
  db.exec(`
    CREATE TABLE IF NOT EXISTS intake (
      pk TEXT NOT NULL, receipt TEXT NOT NULL, metadata TEXT NOT NULL, content BLOB NOT NULL,
      PRIMARY KEY(pk, receipt)
    );
    CREATE TABLE IF NOT EXISTS journal (
      pk TEXT NOT NULL, kind TEXT NOT NULL, id TEXT NOT NULL, metadata TEXT NOT NULL,
      PRIMARY KEY(pk, kind, id)
    );
    CREATE TABLE IF NOT EXISTS writer (singleton INTEGER PRIMARY KEY CHECK(singleton=1), epoch INTEGER NOT NULL);
    INSERT OR IGNORE INTO writer VALUES(1,1);
  `)
  const epoch = db.prepare('SELECT epoch FROM writer WHERE singleton=1')
  let generation = epoch.get().epoch
  function transaction(work) {
    db.exec('BEGIN IMMEDIATE')
    try {
      if (generation !== epoch.get().epoch) throw new Problem(409, 'Writer superseded.')
      const result = work()
      db.exec('COMMIT')
      return result
    } catch (error) {
      db.exec('ROLLBACK')
      throw error
    }
  }
  const uploads = uploadStore(db, transaction, clock)
  const get = db.prepare('SELECT metadata FROM revisions WHERE pk=? AND sk=?')
  const list = db.prepare('SELECT metadata FROM revisions WHERE pk=? ORDER BY sk')
  const page = db.prepare('SELECT metadata FROM revisions WHERE pk=? AND sk BETWEEN ? AND ? ORDER BY sk DESC LIMIT ?')
  const content = db.prepare('SELECT content FROM revisions WHERE pk=? AND sk=?')
  const put = db.prepare('INSERT INTO revisions VALUES (?,?,?,?) ON CONFLICT(pk,sk) DO NOTHING')
  const stage = db.prepare('INSERT INTO intake VALUES (?,?,?,?)')
  const staged = db.prepare('SELECT metadata, content FROM intake WHERE pk=? AND receipt=?')
  const clear = db.prepare('DELETE FROM intake WHERE pk=? AND receipt=?')
  const pending = db.prepare('SELECT metadata FROM intake WHERE pk=? ORDER BY receipt')
  const append = db.prepare('INSERT INTO journal VALUES (?,?,?,?)')
  const events = db.prepare('SELECT metadata FROM journal WHERE pk=? AND kind=? ORDER BY id')
  const decode = row => JSON.parse(row.metadata)
  const audit = (pk, event) => append.run(pk, 'audit', event.eventId, JSON.stringify(event))
  return {
    uploads,
    maintenance: maintenance(db, transaction, audit, clock),
    phase2: phase2 ? localWorkflows(db, transaction, audit) : undefined,
    promote() {
      generation = transaction(() => db.prepare('UPDATE writer SET epoch=epoch+1 RETURNING epoch').get().epoch)
      return generation
    },
    get: (pk, sk) => JSON.parse(get.get(pk, sk)?.metadata ?? 'null'),
    list: pk => list.all(pk).map(decode),
    history: (pk, start, end, limit) => page.all(pk, start, end, limit).map(decode),
    content: r => Buffer.from(content.get(r.pk, r.sk).content),
    stage(record, bytes) {
      transaction(() => stage.run(record.pk, record.receiptId, JSON.stringify(record), bytes))
      return record.receiptId
    },
    commit(record, receipt, event, { check, operation } = {}) {
      const { pk, sk } = record
      return transaction(() => {
        check?.()
        const row = staged.get(pk, receipt)
        if (!row || row.metadata !== JSON.stringify(record) ||
            row.content.length !== record.size || digest(row.content) !== record.sha256)
          throw Error('Staged upload could not be verified.')
        const won = put.run(pk, sk, row.metadata, row.content).changes === 1
        if (won) {
          audit(pk, event)
          append.run(pk, 'outbox', event.eventId, JSON.stringify(event))
          if (operation) uploads.completeWithinTransaction(operation, record)
        }
        // A definite conflict leaves no committed reference to these temporary bytes.
        clear.run(pk, receipt)
        return won ? record : null
      })
    },
    audit: (pk, event) => transaction(() => audit(pk, event)),
    entries: (pk, kind) => (kind === 'pending' ? pending.all(pk) : events.all(pk, kind)).map(decode),
    snapshot: destination => backup(db, destination),
    close: () => db.close()
  }
}
