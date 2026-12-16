// Emit only test identifiers and outcomes. Keep stack traces and local paths out of shared evidence.
import { basename } from 'node:path'

export default async function* report(events) {
  for await (const { type, data } of events) {
    if (type !== 'test:pass' && type !== 'test:fail') continue
    const status = data.skip ? 'SKIP' : data.todo ? 'TODO' : type === 'test:pass' ? 'PASS' : 'FAIL'
    yield JSON.stringify({ file: basename(data.file || 'unknown'), name: data.name, status }) + '\n'
  }
}
