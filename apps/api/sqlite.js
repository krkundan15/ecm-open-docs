import { DatabaseSync } from 'node:sqlite'

export function sqlite(path) {
  const db = new DatabaseSync(path)
  db.exec('PRAGMA busy_timeout=5000; CREATE TABLE IF NOT EXISTS revisions (pk TEXT, sk TEXT, metadata TEXT, content BLOB, PRIMARY KEY(pk,sk))')
  const get = db.prepare('SELECT metadata FROM revisions WHERE pk=? AND sk=?')
  const list = db.prepare('SELECT metadata FROM revisions WHERE pk=? ORDER BY sk')
  const content = db.prepare('SELECT content FROM revisions WHERE pk=? AND sk=?')
  const put = db.prepare('INSERT INTO revisions VALUES (?,?,?,?) ON CONFLICT(pk,sk) DO NOTHING')
  return {
    get: (pk, sk) => JSON.parse(get.get(pk, sk)?.metadata ?? 'null'),
    list: pk => list.all(pk).map(r => JSON.parse(r.metadata)),
    content: r => Buffer.from(content.get(r.pk, r.sk).content),
    insert: (r, bytes) => put.run(r.pk, r.sk, JSON.stringify(r), bytes).changes === 1,
    close: () => db.close()
  }
}
