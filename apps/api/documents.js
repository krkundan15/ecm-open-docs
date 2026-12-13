import { createHash } from 'node:crypto'

export const customers = [
  { id: 'CUST1001', name: 'Olivia Bennett', segment: 'Personal banking' },
  { id: 'CUST1002', name: 'Ethan Parker', segment: 'Business banking' },
  { id: 'CUST1003', name: 'Sofia Chen', segment: 'Personal banking' }
]
export const categories = ['Legal', 'Identity', 'Financial', 'Correspondence', 'Other']
export const maxBytes = 10 * 1024 * 1024
export const digest = bytes => createHash('sha256').update(bytes).digest('hex')
export class Problem extends Error {
  constructor(status, message) { super(message); this.status = status }
}
const conflict = () => new Problem(409, 'Another revision was saved. Refresh before trying again.')
const missing = () => new Problem(404, 'Document or customer unavailable.')
const key = (id, version) => id + '#' + String(version).padStart(10, '0')

export function repository(store, tenant, allowed) {
  function partition(customer) {
    if (!allowed.includes(customer)) throw missing()
    return tenant + '#' + customer
  }

  async function read(customer, id, version) {
    const record = await store.get(partition(customer), key(id, version))
    if (!record) throw missing()
    const bytes = await store.content(record)
    if (bytes.length !== record.size || digest(bytes) !== record.sha256)
      throw new Problem(422, 'Integrity check failed. Download blocked.')
    return { record, bytes }
  }

  async function save(customer, input, bytes) {
    const pk = partition(customer)
    const { id, base, filename } = input
    if (!/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/.test(id) || !Number.isInteger(base) || base < 0 || base > 999999999 ||
        typeof filename !== 'string' || !filename.trim() || filename.length > 160 || /[\\/\x00-\x1f]/.test(filename) ||
        !bytes.length || bytes.length > maxBytes)
      throw new Problem(400, 'Choose a non-empty file up to 10 MB with a valid name.')
    const prior = base ? await store.get(pk, key(id, base)) : null
    if (base && !prior) throw missing()
    const { title, category } = prior || input
    if (typeof title !== 'string' || !title.trim() || title.length > 100 || !categories.includes(category))
      throw new Problem(400, 'Provide a document title and category.')
    const sha256 = digest(bytes)
    const sk = key(id, base + 1)
    function replay(existing) {
      if (existing?.sha256 === sha256 && existing.title === title && existing.category === category)
        return existing
      throw conflict()
    }
    const current = await store.get(pk, sk)
    if (current) return replay(current)
    if (prior?.sha256 === sha256) return prior
    const record = { pk, sk, id, title, category, filename, version: base + 1, sha256,
      size: bytes.length, created: new Date().toISOString() }
    // The unique (customer, document + next version) key arbitrates concurrent writers.
    if (await store.insert(record, bytes)) return record
    return replay(await store.get(pk, sk))
  }
  return { save, read, list: customer => store.list(partition(customer)) }
}

export function publicRecord({ pk, sk, objectKey, objectVersion, ...fields }) {
  return fields
}
