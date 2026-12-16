import { randomUUID } from 'node:crypto'
import { isDeepStrictEqual } from 'node:util'
import { digest, Problem } from './documents.js'

const day = 86400000
const minimumAge = new Map([['standard', day], ['extended', 30 * day]])

// Trusted, local operator functions. No browser route has access to these methods.
export function maintenance(db, transaction, audit, clock) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS preservation (
      pk TEXT, id TEXT, class TEXT NOT NULL, held INTEGER NOT NULL, PRIMARY KEY(pk,id)
    );
    CREATE TABLE IF NOT EXISTS delivery (
      pk TEXT, consumer TEXT, cursor INTEGER NOT NULL, PRIMARY KEY(pk,consumer)
    );
    CREATE TABLE IF NOT EXISTS work_order (
      seq INTEGER PRIMARY KEY AUTOINCREMENT, pk TEXT NOT NULL, id TEXT NOT NULL, UNIQUE(pk,id)
    );
    CREATE INDEX IF NOT EXISTS work_partition ON work_order(pk,seq);
    CREATE TRIGGER IF NOT EXISTS order_work AFTER INSERT ON journal WHEN NEW.kind='outbox'
    BEGIN
      INSERT INTO work_order(pk,id) VALUES(NEW.pk,NEW.id);
    END;
    INSERT INTO work_order(pk,id)
      SELECT j.pk,j.id FROM journal j WHERE j.kind='outbox'
      AND NOT EXISTS (SELECT 1 FROM work_order w WHERE w.pk=j.pk AND w.id=j.id) ORDER BY j.rowid;
  `)
  function log(pk, actor, action, details) {
    if (typeof actor !== 'string' || !actor.trim()) throw new TypeError('Operator required')
    audit(pk, { eventId: randomUUID(), time: new Date(clock()).toISOString(), actor, action, ...details })
  }
  function preserve(pk, id, { retention, held }, actor) {
    if (!minimumAge.has(retention) || typeof held !== 'boolean') throw new TypeError('Invalid preservation policy')
    transaction(() => {
      db.prepare('INSERT OR REPLACE INTO preservation VALUES(?,?,?,?)').run(pk, id, retention, Number(held))
      log(pk, actor, 'preservation-set', { id, retention, held })
    })
  }
  const policy = db.prepare('SELECT class, held FROM preservation WHERE pk=? AND id=?')
  const target = db.prepare('SELECT 1 FROM revisions WHERE pk=? AND sk=?')
  const staged = db.prepare('SELECT receipt,metadata FROM intake WHERE pk=?')
  const stagedBytes = db.prepare('SELECT content FROM intake WHERE pk=? AND receipt=?')
  const partial = db.prepare('SELECT actor,operation,touched,metadata,content FROM uploads WHERE pk=? AND version IS NULL')

  function review(pk) {
    const results = []
    function add(meta, touched, ref, uncertain) {
      const { id } = meta
      const rule = policy.get(pk, id)
      const age = minimumAge.get(rule?.class ?? 'standard')
      const status = rule?.held ? 'held'
        : uncertain || !age || !Number.isFinite(touched) ? 'investigate'
        : clock() - touched < age ? 'retained' : 'eligible'
      results.push({ pk, id, ...ref, touched, status })
    }
    for (const { metadata, receipt } of staged.iterate(pk)) {
      const m = JSON.parse(metadata)
      const bytes = stagedBytes.get(pk, receipt).content
      const uncertain = m.pk !== pk || m.receiptId !== receipt ||
        m.sk !== m.id + '#' + String(m.version).padStart(10, '0') ||
        target.get(pk, m.sk) || bytes.length !== m.size || digest(bytes) !== m.sha256
      add(m, Date.parse(m.created), { receipt }, uncertain)
    }
    for (const { metadata, actor, operation, touched, content } of partial.iterate(pk)) {
      const m = JSON.parse(metadata)
      const uncertain = !Number.isSafeInteger(m.size) || content.length > m.size ||
        (content.length === m.size && digest(content) !== m.sha256) ||
        target.get(pk, m.id + '#' + String(m.base + 1).padStart(10, '0'))
      add(m, touched, { actor, operation }, uncertain)
    }
    return results
  }

  // Re-evaluate the exact reviewed candidate under the write lock, including holds.
  function discard(candidate, reviewer) {
    return transaction(() => {
      const { pk, receipt, actor, operation, id } = candidate
      if (candidate.status !== 'eligible' ||
          !review(pk).some(r => isDeepStrictEqual(r, candidate)))
        throw new Problem(409, 'Intake requires a new review.')
      if (receipt) db.prepare('DELETE FROM intake WHERE pk=? AND receipt=?').run(pk, receipt)
      else db.prepare("UPDATE uploads SET content=X'', version=-1 WHERE pk=? AND actor=? AND operation=?")
        .run(pk, actor, operation)
      log(pk, reviewer, 'intake-discarded', { id, receipt, operation, uploader: actor })
    })
  }

  // Outbox rows are append-only. Record success only after the consumer returns.
  // Re-delivery after a crash is intentional. Consumers deduplicate by eventId.
  const position = db.prepare('SELECT cursor FROM delivery WHERE pk=? AND consumer=?')
  const batch = db.prepare(`SELECT w.seq, w.id, j.metadata FROM work_order w LEFT JOIN journal j
    ON j.pk=w.pk AND j.id=w.id AND j.kind='outbox'
    WHERE w.pk=? AND w.seq>? ORDER BY w.seq LIMIT ?`)
  const ack = db.prepare(`INSERT INTO delivery VALUES(?,?,?) ON CONFLICT(pk,consumer)
    DO UPDATE SET cursor=max(cursor,excluded.cursor)`)
  async function deliver(pk, consumer, handle, limit = 100) {
    if (!consumer || !Number.isInteger(limit) || limit < 1 || limit > 1000) throw new TypeError('Invalid delivery request')
    const rows = transaction(() => batch.all(pk, position.get(pk, consumer)?.cursor ?? 0, limit))
    for (const row of rows) {
      const event = JSON.parse(row.metadata)
      if (event?.eventId !== row.id) throw Error('Missing or inconsistent outbox event.')
      await handle(event)
    }
    if (rows.length) transaction(() => ack.run(pk, consumer, rows.at(-1).seq))
    return rows.length
  }
  return { preserve, review, discard, deliver }
}
