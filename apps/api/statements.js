import { randomUUID } from 'node:crypto'
import { digest, maxBytes, Problem } from './documents.js'

const key = s => typeof s === 'string' && /^[A-Za-z0-9_-]{1,64}$/.test(s)
const period = s => typeof s === 'string' && /^\d{4}-(0[1-9]|1[0-2])$/.test(s)
const positive = n => Number.isSafeInteger(n) && n > 0
const line = (s, max) => typeof s === 'string' && s.isWellFormed() && s.trim() &&
  s.length <= max && !/[\x00-\x1f]/.test(s)
const unavailable = () => new Problem(404,'Statement unavailable.')
function ensure(ok) {
  if (!ok) throw new Problem(422,'Report resources, pages or controls do not reconcile.')
}

// A bounded line-data fixture. Independent per-member controls define the expected page set.
function reconcile(input) {
  const { report, month, generation, layout, controls, pages, totalCents } = input ?? {}
  ensure(key(report) && period(month) && positive(generation) &&
    line(layout?.heading,128) && line(layout?.overlay,128) && line(layout?.font,64) &&
    Array.isArray(controls) && controls.length && controls.length <= 1000 &&
    Array.isArray(pages) && pages.length && pages.length <= 5000 && Number.isSafeInteger(totalCents))
  const statements = new Map()
  const accounts = new Set()
  let expectedPages = 0
  for (const control of controls) {
    const { statement, account, count, cents } = control ?? {}
    ensure(key(statement) && key(account) && !accounts.has(account) && !statements.has(statement) &&
      positive(count) && count <= pages.length && Number.isSafeInteger(cents))
    accounts.add(account)
    expectedPages += count
    statements.set(statement, { statement, account, count, cents, rows:new Map(), sum:0 })
  }
  ensure(expectedPages === pages.length)
  let sum = 0
  for (const page of pages) {
    const { statement, account, number, cents, text } = page ?? {}
    const member = statements.get(statement)
    ensure(member && member.account === account && positive(number) && number <= member.count &&
      !member.rows.has(number) && Number.isSafeInteger(cents) && line(text,2048))
    member.rows.set(number, { number, cents, text })
    member.sum += cents
    sum += cents
    ensure(Number.isSafeInteger(member.sum) && Number.isSafeInteger(sum))
  }
  ensure(sum === totalCents)
  const members = []
  for (const m of statements.values()) {
    ensure(m.rows.size === m.count && m.sum === m.cents)
    const ordered = [...m.rows.values()].sort((a,b) => a.number - b.number)
    members.push({ statement:m.statement, account:m.account, cents:m.cents, pages:ordered })
  }
  const resources = { heading:layout.heading, overlay:layout.overlay, font:layout.font }
  return { report, month, generation, resources, totalCents, pageCount:pages.length, members }
}

export function render(run, member) {
  const { heading, overlay, font } = run.resources
  return member.pages.map(p => [heading, run.month, member.statement, member.account,
    'Page ' + p.number + ' of ' + member.pages.length, p.text, 'Amount in cents ' + p.cents,
    overlay, 'Typeface ' + font].join('\n'))
}

export function statementArchive(db, transaction, audit) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS report_generations (
      pk TEXT, report TEXT, month TEXT, generation INTEGER, receipt TEXT UNIQUE,
      source TEXT NOT NULL, seal TEXT NOT NULL, expired INTEGER DEFAULT 0,
      PRIMARY KEY(pk,report,month,generation)
    );
    CREATE TABLE IF NOT EXISTS statement_index (
      pk TEXT, report TEXT, month TEXT, generation INTEGER, account TEXT, statement TEXT,
      position INTEGER NOT NULL, sha256 TEXT NOT NULL, holdId TEXT UNIQUE,
      PRIMARY KEY(pk,report,month,generation,account),
      UNIQUE(pk,report,month,generation,statement)
    );
    CREATE INDEX IF NOT EXISTS statement_lookup ON statement_index(pk,account,month,report,generation);
  `)
  const find = db.prepare(`SELECT i.*, g.source, g.seal, g.expired, g.receipt FROM statement_index i
    JOIN report_generations g USING(pk,report,month,generation)
    WHERE i.pk=? AND i.report=? AND i.month=? AND i.generation=? AND i.account=?`)
  const held = db.prepare('SELECT held FROM preservation WHERE pk=? AND id=?')
  const generation = db.prepare('SELECT * FROM report_generations WHERE pk=? AND report=? AND month=? AND generation=?')
  const head = db.prepare('SELECT max(generation) AS latest FROM report_generations WHERE pk=? AND report=? AND month=?')
  const insert = db.prepare('INSERT INTO statement_index VALUES(?,?,?,?,?,?,?,?,?)')

  return ({ actor, partition, event, inspect }) => {
    function scope(customer, action, ref) {
      return partition(customer,action,ref.report,ref.generation,
        { kind:'statement', account:ref.account, month:ref.month })
    }
    function log(pk, action, ref, details) {
      audit(pk, { ...event(action,{ id:ref.report, version:ref.generation }), month:ref.month, ...details })
    }
    async function sealReport(customer, input) {
      const run = reconcile(input)
      const { report, month, generation:version, members, totalCents, pageCount } = run
      const check = () => scope(customer,'archive',run)
      const pk = check()
      const source = JSON.stringify({ pk, ...run })
      const buffer = Buffer.from(source)
      ensure(buffer.length <= maxBytes && await inspect(buffer,'statement-run.txt') === true)
      const sha256 = digest(buffer)
      const summary = receiptId => ({ report, month, generation:version, receiptId, sha256,
        statements:members.length, pageCount, totalCents })
      return transaction(() => {
        check()
        const previous = generation.get(pk,report,month,version)
        if (previous && previous.seal === sha256 && previous.source === source) return summary(previous.receipt)
        if (version !== (head.get(pk,report,month).latest ?? 0) + 1)
          throw new Problem(409,'Report generation already sealed or out of order.')
        const receiptId = randomUUID()
        db.prepare('INSERT INTO report_generations VALUES(?,?,?,?,?,?,?,0)')
          .run(pk,report,month,version,receiptId,source,sha256)
        members.forEach((member,position) => {
          const print = render(run,member).join('\f')
          insert.run(pk,report,month,version,member.account,member.statement,position,digest(print),randomUUID())
        })
        log(pk,'report-sealed',run,summary(receiptId))
        return summary(receiptId)
      })
    }
    function locate(customer, action, ref) {
      if (!key(ref?.report) || !period(ref.month) || !positive(ref.generation) || !key(ref.account))
        throw unavailable()
      const pk = scope(customer,action,ref)
      const row = find.get(pk,ref.report,ref.month,ref.generation,ref.account)
      if (!row) throw unavailable()
      return row
    }
    function reprint(customer, ref, page) {
      return transaction(() => {
        const row = locate(customer,'reprint',ref)
        if (row.expired && !held.get(row.pk,row.holdId)?.held) throw unavailable()
        ensure(digest(row.source) === row.seal)
        const run = JSON.parse(row.source)
        const member = run.members[row.position]
        ensure(run.pk === row.pk && run.report === row.report && run.month === row.month &&
          run.generation === row.generation && member?.account === row.account && member.statement === row.statement)
        if (page !== undefined && (!positive(page) || page > member.pages.length)) throw unavailable()
        const pages = render(run,member)
        ensure(digest(pages.join('\f')) === row.sha256)
        const bytes = Buffer.from(page === undefined ? pages.join('\f') : pages[page-1])
        const sha256 = digest(bytes)
        log(row.pk,'statement-reprinted',row,{ receiptId:row.receipt, statement:row.statement, page, sha256 })
        scope(customer,'reprint',row)
        return { statement:row.statement, generation:row.generation, page, receiptId:row.receipt,
          pageCount:pages.length, bytes, sha256 }
      })
    }
    function holdStatement(customer, ref, active) {
      if (typeof active !== 'boolean') throw new Problem(400,'Explicit hold state required.')
      transaction(() => {
        const row = locate(customer,'preserve',ref)
        if (active && row.expired && !held.get(row.pk,row.holdId)?.held) throw unavailable()
        db.prepare("INSERT INTO preservation VALUES(?,?,'standard',?) ON CONFLICT(pk,id) DO UPDATE SET held=excluded.held")
          .run(row.pk,row.holdId,Number(active))
        log(row.pk,'statement-hold',row,{ actor, statement:row.statement, active })
      })
    }
    function expireReport(customer, { report, month, generation:version }) {
      if (!key(report) || !period(month) || !positive(version)) throw unavailable()
      const ref = { report, month, generation:version }
      transaction(() => {
        const pk = scope(customer,'expire',ref)
        const row = generation.get(pk,report,month,version)
        if (!row) throw unavailable()
        if (row.expired) return
        db.prepare('UPDATE report_generations SET expired=1 WHERE pk=? AND report=? AND month=? AND generation=?')
          .run(pk,report,month,version)
        log(pk,'report-expired',ref,{ receiptId:row.receipt })
      })
    }
    return { sealReport, reprint, holdStatement, expireReport }
  }
}
