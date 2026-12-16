import { readFileSync, readdirSync } from 'node:fs'
import { examples } from '../../docs/poc-content-identity/verify.mjs'
import { parseRegister, suites } from '../verification/checks.js'

const groups = [
  ['documents','Originals','P1.1'], ['engine','Custody','P1.2'], ['intake','Intake','P1.3'],
  ['recovery','Recovery','P1.4'], ['aws-offline','Simulated AWS','P1.5'], ['lifecycle','Storage lifecycle','P1.5'],
  ['scale','Scale model','P1.6'], ['verification','Verification','P1.6'], ['phase2','Phase 2'],
  ['phase3','Phase 3'], ['phase4','Phase 4'], ['phase5','Phase 5'], ['phase6','Phase 6'], ['phase7','Phase 7'],
  ['phase8','Phase 8'], ['phase9','Phase 9'], ['phase10','Phase 10'], ['poc-content-identity','Content identity'],
  ['poc-native-ocr-icr','Recognition trial','P4.2'], ['scans','Scan review'], ['review','Review controls']
]

// Read declarations without importing a test file or executing a single test.
export function catalogue() {
  const phases = parseRegister(readFileSync('docs/acceptance.md','utf8'))
  const rules = new Map(phases.flatMap(p=>p.rows.map(r=>[r.code,r])))
  const cases = []
  const browser = (id,title,expected) => cases.push({ id,title,expected,group:'Browser journeys',kind:'Playwright' })
  browser('original','Retrieve the original Power of Attorney',
    'Find Power of Attorney, open version 1 and download it. Compare the downloaded bytes and SHA-256 with the original, while version 3 remains current.')
  browser('revision','File a document and add a revision',
    'Upload a synthetic document, save a changed version, reload the workspace and confirm both versions remain available.')
  browser('isolation','Switch customers without leaking results',
    'Create a customer-specific file. It must disappear from search when the customer changes and return only in the original customer’s workspace.')
  for (const [id, label] of [['desktop','desktop'],['phone','phone']]) {
    browser(id,'Resume an interrupted upload on '+label,rules.get('P1.8').rule)
    cases.at(-1).code = 'P1.8'
  }
  cases.push({ id:'population', group:'Recovery drill', kind:'SQLite drill', code:'P1.7',
    title:'Restore 15,000 revisions and reconcile every receipt', expected:rules.get('P1.7').rule })

  const files = new Set(readdirSync('tests').filter(f=>/\.test\.[cm]?js$/.test(f)))
  for (const [stem,group,criterion] of groups) {
    const identity = stem === 'poc-content-identity'
    if(stem==='phase10') {
      for(const width of [1440,390])for(const [flow,code,label,expected] of [
        ['dataset','ML.1','Verify the dataset','Reproduce the permission manifest across 32 scoped examples. Training stays disabled.'],
        ['withdrawal','ML.1','Withdraw a source','Stop processing, quarantine the shadow version, clear staging and rebuild with 31 examples.'],
        ['evaluation','ML.2','Evaluate a candidate','Compare 24 paired decisions, quarantine the unsafe trial and keep promotion blocked.']
      ])cases.push({id:'phase10-'+flow+'-'+width,group,width,flow,code,kind:'Playwright',
        title:label+' on '+(width===390?'phone':'desktop'),expected})
    }
    if(stem==='phase9') {
      for(const width of [1440,390]) {
        const device=width===390?'phone':'desktop'
        for(const id of ['A','B'])cases.push({id:'phase9-'+id+'-'+width,group,width,flow:'campaign'+id,code:'P9.'+id,kind:'Playwright',
          title:'Verify sample 9'+id+' on '+device,
          expected:'Inspect the signed local inventory, permission checks and shard recovery. The billion-scale numbers must remain projections.'})
        cases.push({id:'phase9-notice-'+width,group,width,flow:'noticeProof',code:'P4.2',kind:'Playwright',
          title:'Review a signed source on '+device,
          expected:'Keep the original unknown digit visible, inspect the separate signed record and reject a wrong revision.'})
      }
      for(const id of ['A','B'])cases.push({id:'inventory-'+id,group,code:'P9.'+id,kind:'SQLite drill',
        title:'Reconcile '+(id==='A'?'1,000,000':'1,250,000')+' local documents for sample 9'+id,
        expected:'Keep 1.2 GB free. Verify each encrypted revision, signed shard roots and a restored store. Run separate local service controls. No full-scale qualification.'})
    }
    if(stem==='phase8') {
      for(const width of [1440,390]) {
        const device=width===390?'phone':'desktop'
        cases.push({id:'phase8-readiness-'+width,group,width,flow:'readiness',code:'P8.3',kind:'Playwright',
          title:'Inspect the switch, reversal and three restored pages on '+device,
          expected:'Compare all three page images, inspect the two changes replayed back and verify sign-out. The decision stays at coexistence.'})
        cases.push({id:'phase8-loss-'+width,group,width,flow:'loss',code:'P4.2',kind:'Playwright',
          title:'Check single-scan ambiguity on '+device,
          expected:'Show nine possible first digits, no automatic selection and an unchanged original after reprocessing.'})
      }
      cases.push({id:'paired-trials',group,code:'P8.1',kind:'SQLite drill',
        title:'Measure 12 pairs of local working and archive trials',
        expected:'Run 24 self-controls with separate fresh and warm measurements. No incumbent comparison or release approval can be inferred.'})
    }
    if(stem==='phase7') {
      for(const width of [1440,390]) {
        const device=width===390?'phone':'desktop'
        cases.push({id:'phase7-capacity-'+width,group,width,flow:'capacity',code:'P7.1',kind:'Playwright',
          title:'Review cell capacity and recovery on '+device,
          expected:'Sign in as a synthetic administrator, inspect four cells, both routing changes and zone recovery. Sign out and verify the report clears.'})
        cases.push({id:'phase7-loss-'+width,group,width,flow:'loss',code:'P4.2',kind:'Playwright',
          title:'Inspect a fully covered digit on '+device,
          expected:'Keep the missing digit visible as unknown. Reject a placeholder review without recapture or changes to the source.'})
      }
      cases.push({id:'restore-million',group,code:'P7.1',kind:'SQLite drill',
        title:'Recover one million encrypted revisions from backup',
        expected:'Keep 1.1 GB free. Replace a disposable synthetic source from its offline backup and verify all receipts on the restored copy.'})
      cases.push({id:'four-cells',group,code:'P7.2',kind:'SQLite drill',
        title:'Run mixed traffic across four cells and reverse the move',
        expected:'Load 10,000 base documents, replay both moves and verify all 210 report pages. Separate partial searches from complete queries.'})
    }
    if(stem==='phase6') {
      for(const width of [1440,390]) {
        const device=width===390?'phone':'desktop'
        cases.push({id:'phase6-operations-'+width,group,width,flow:'operations',code:'P6.2',kind:'Playwright',
          title:'Rehearse isolated recovery as an administrator on '+device,
          expected:'Check the monthly counters, run five simulated faults, reconcile both recovery routes and sign out.'})
        cases.push({id:'phase6-single-'+width,group,width,flow:'single',code:'P4.2',kind:'Playwright',
          title:'Verify a notice on one scan on '+device,
          expected:'Inspect the obscured digit and the words on the same page. No second capture or automatic approval.'})
      }
      cases.push({id:'volume',group,code:'P6.1',kind:'SQLite drill',
        title:'Store and verify one million encrypted revisions',
        expected:'Reopen the temporary database, reconcile every revision and sample both tenants. Keep 1 GB free for the temporary database and safety margin.'})
    }
    if(stem==='phase5') {
      for (const width of [1440,390]) {
        cases.push({id:'renewal-'+width,group,width,flow:'renewal',code:'P5.1',kind:'Playwright',
          title:'Verify and publish a renewal by '+(width===390?'phone':'keyboard'),
          expected:'Verify the original clause, confirm the fact and publish it separately. Check API and MCP parity and revoke access.'})
        cases.push({id:'rescan-'+width,group,width,flow:'rescan',code:'P4.2',kind:'Playwright',
          title:'Compare degraded and second captures on '+(width===390?'phone':'desktop'),
          expected:'Preserve the obscured digit on the first capture. Inspect the verified second capture and keep the suggestion under human review.'})
      }
      cases.push({id:'parity',group,code:'P5.1',kind:'Playwright',title:'Compare 10,000 records across two tenants',
        expected:rules.get('P5.1').rule})
    }
    if (stem === 'phase4') {
      for (const [flow,title,code] of [
        ['review','Verify and correct a handwritten amendment','P4.1'],
        ['manual','Review the original with recognition disabled','P4.1'],
        ['admin','Review integrations and a simulated performance exception','P4.A']
      ]) for (const width of [1440,390]) cases.push({
        id:flow+'-'+width, group, width, flow, kind:'Playwright', code,
        title:title+' on '+(width===390?'phone':'desktop'), expected:rules.get(code).rule
      })
    }
    if (stem === 'phase3') {
      for (const width of [1440,390]) cases.push({
        id:'migration-'+width, group, width, kind:'Playwright', code:'P3.2',
        title:'Rehearse reversible migration on '+(width===390?'phone':'desktop'),
        expected:'Observe a failed partition, a simulated permission approval, a signed round trip and a return to the unchanged source. Both historical links must match.'
      })
    }
    if (stem === 'phase2') cases.push({ id:'phase2-demo', group, kind:'Service demonstration',
      title:'Release an agreement and reprint a held statement',
      expected:'A private edit leaves version 3 readable. The batch totals reconcile and the held statement keeps its original checksum after expiry.' })
    const file = stem + (identity || ['review','phase3','phase4','phase5','phase6','phase7','phase8','phase9','phase10','poc-native-ocr-icr'].includes(stem) ? '.test.mjs' : '.test.js')
    if (!files.delete(file)) throw Error('Missing review suite ' + file)
    const source = readFileSync('tests/'+file,'utf8')
    const literals = [...source.matchAll(/^\s*test\('([^']+)',/gm)].map(m=>m[1])
    const generated = identity
      ? Object.keys(examples).flatMap(type=>[
          'Identity demo · '+type+' verifies offline and matches its browser fixture',
          'Identity demo · '+type+' rejects modified bytes, altered claims and an unapproved header'])
      : []
    const names = [...generated, ...literals]
    const baseline = suites.flat().find(([name])=>name===stem)?.[1] ?? 1
    if (names.length < baseline || new Set(names).size !== names.length ||
        source.match(/^\s*test(?:\.\w+)?\(/gm)?.length !== literals.length + (identity ? 2 : 0))
      throw Error('Review test declarations in ' + file + ' before proceeding.')
    for (const [index,name] of names.entries()) {
      const code = criterion || name.match(/^(?:P[2-9]|ML)\.[\dAB]+/)?.[0]
      const title = name.replace(/^(?:P[2-9]|ML)\.[\dAB]+ · /,'')
      const mediaCase = index < generated.length
      const expected = mediaCase
        ? (index%2 ? 'Reject changed bytes and filing claims. The browser should display a SHA-256 mismatch.' :
          'Verify the signed fixture in the browser and match its independently expected filing.')
        : identity ? 'Private fields stay outside the original PDF and public claim. The private claim must match the signed bytes.'
        : stem === 'review' ? 'The review controller must enforce the stated transition without starting any other case.'
        : stem==='phase10' ? 'Check this synthetic scenario only. The release gate stays open. '+rules.get(code).rule
        : ['phase7','phase8','phase9'].includes(stem) && code==='P4.2' ? 'Test safe abstention. The frozen single-scan benchmark remains below 98%. A passing check does not approve OCR quality.'
        : ['phase8','phase9'].includes(stem) ? 'Check the synthetic assertion only. Release requirement remains open. '+rules.get(code).rule
        : rules.get(code)?.rule
      if (!expected) throw Error('Missing acceptance rule for ' + file)
      cases.push({ id:stem+'-'+index, file, name, title:title[0].toUpperCase()+title.slice(1), group,
        kind:mediaCase ? 'Playwright + Node' : 'Node test', code, expected,
        ...(mediaCase && { media:Object.keys(examples)[Math.floor(index/2)], altered:!!(index%2) }) })
    }
  }
  if (files.size) throw Error('Add new suites to the review catalogue: '+[...files].join(', '))
  if (process.platform === 'win32') cases.push({ id:'windows', group:'Windows setup', kind:'Windows smoke test',
    title:'Verify the bundled Windows launcher',
    expected:'Run tests/windows-pnpm.cmd with a minimal PATH. Confirm pnpm can find Node 24 and forward the exit code.' })
  return cases
}
