import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import { homedir } from 'node:os'
import { join } from 'node:path'
import { once } from 'node:events'
import { server } from '../../apps/api/server.js'
import { sqlite } from '../../apps/api/sqlite.js'
import { repository, customers, chunkBytes } from '../../apps/api/documents.js'
import { prepareSamples } from '../../apps/api/samples.js'

export function playwright() {
  const require = createRequire(import.meta.url)
  try { return require('playwright') } catch {
    return require(join(homedir(), '.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright'))
  }
}

export async function browserCheck({ viewports = [[1440, 900], [390, 844]], show = async () => {} } = {}) {
  const { chromium } = playwright()
  const browser = await chromium.launch({ channel: 'chrome', headless: true })
  const store = sqlite(':memory:')
  const repo = repository(store, 'demo', customers.map(c => c.id))
  const app = server(repo, 'Local')
  const observations = []
  try {
    await prepareSamples(repo)
    app.listen(0, '127.0.0.1')
    await once(app, 'listening')
    const origin = 'http://127.0.0.1:' + app.address().port
    for (const [width, height] of viewports) {
      const page = await browser.newPage({ viewport: { width, height } })
      page.setDefaultTimeout(8000)
      const title = 'Synthetic-' + width
      const payload = Buffer.alloc(chunkBytes + 900, width % 255)
      const offsets = []
      await page.route('**/*', route => {
        const request = route.request()
        const url = new URL(request.url())
        if (url.origin !== origin) return route.abort()
        if (request.method() === 'PUT' && url.pathname.includes('/uploads/')) {
          offsets.push(Number(url.searchParams.get('offset')))
          if (offsets.length === 2) return route.abort()
        }
        return route.continue()
      })
      await page.goto(origin)
      for (let attempt = 0; attempt < 2; attempt++) {
        await page.click('#upload')
        await page.setInputFiles('#file', { name: title + '.txt', mimeType: 'text/plain', buffer: payload })
        await show(page, attempt ? 'Reselect the same file after reload' : 'Choose a file larger than one chunk')
        assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth &&
          document.querySelector('form').getBoundingClientRect().right <= innerWidth))
        await page.click('form button')
        if (!attempt) {
          await page.waitForSelector('#error:not(:empty)')
          await show(page, 'Second chunk interrupted · no revision published')
          assert.equal((await repo.list('CUST1001')).filter(r => r.title === title).length, 0)
          await page.reload()
        }
      }
      await page.waitForSelector('dialog[open]', { state: 'hidden' })
      await page.getByRole('button', { name: new RegExp(title) }).first().waitFor()
      assert.deepEqual(offsets, [0, chunkBytes, chunkBytes])
      const matches = (await repo.list('CUST1001')).filter(r => r.title === title)
      assert.equal(matches.length, 1)
      assert.deepEqual((await repo.read('CUST1001', matches[0].id, 1)).bytes, payload)
      await show(page, 'Resumed at byte 1,048,576 · one verified revision')
      observations.push({ width, height, offsets, revisions: matches.length, verifiedBytes: payload.length })
      await page.close()
    }
    return observations
  } finally {
    await browser.close()
    app.close()
    store.close()
  }
}
