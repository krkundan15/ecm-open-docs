export const suites = [
  [['documents', 8]], [['engine', 9]], [['intake', 8]], [['recovery', 5]],
  [['aws-offline', 4], ['lifecycle', 3]], [['scale', 1], ['verification', 4]]
]

export const required = {
  tenants: 2, documents: 10000, workingDocuments: 5000, issuedStatements: 5000,
  restoredRevisions: 15000, receipts: 15000, authorisedReads: 15000, delivered: 15000,
  auditCheckpoints: 2, crossTenantDenials: 5000, replays: 100, conflicts: 100,
  unmatchedReceipts: 0, byteMismatches: 0, pendingUploads: 0, wrongVersions: 0,
  duplicateReceipts: 0, crossTenantDisclosures: 0
}

export function suitePassed(expected, tests) {
  return tests.every(t => t.status === 'PASS') && expected.every(([name, minimum]) => {
    const matches = tests.filter(t => t.file === name + '.test.js')
    return new Set(matches.map(t => t.name)).size >= minimum
  })
}

export function custodyPassed(drill) {
  return drill?.result === 'PASS' && Object.entries(required).every(([key, value]) => drill[key] === value) &&
    Number.isFinite(drill.restoreAndReconcileMs) && drill.restoreAndReconcileMs >= 0
}

export function browserPassed(rows) {
  return [[1440, 900], [390, 844]].every(([width, height]) => rows.some(r =>
    r.width === width && r.height === height && r.revisions === 1 && r.verifiedBytes === 1049476 &&
    JSON.stringify(r.offsets) === '[0,1048576,1048576]'))
}

// The Markdown register is the single source of gate descriptions and acceptance rules.
export function parseRegister(markdown) {
  const phases = markdown.split(/^## /m).slice(1).map(section => {
    const [heading, owner] = section.trim().split(/\r?\n(?:\r?\n)?/)
    const [id, title] = heading.split(' · ')
    const rows = section.split(/\r?\n/).filter(line => /^\| (P\d|ML)/.test(line)).map(line => {
      const cells = line.split('|').slice(1, -1).map(s => s.trim())
      if (cells.length !== 5 || cells.some(c => !c)) throw Error('Invalid criterion in ' + id)
      const [code, label, exercise, rule, evidence] = cells
      return { code, label, exercise, rule, evidence }
    })
    if (!title || !owner || !rows.length) throw Error('Incomplete gate ' + id)
    return { id, title, owner, rows }
  })
  const ids = phases.map(p => p.id).join(',')
  const codes = phases.flatMap(p => p.rows.map(row => row.code))
  if (ids !== 'P1,P2,P3,P4,P5,P6,P7,P8,P9,Learning' || new Set(codes).size !== codes.length ||
      phases[0].rows.map(r => r.code).join(',') !== 'P1.1,P1.2,P1.3,P1.4,P1.5,P1.6,P1.7,P1.8,P1.A,P1.B,P1.C,P1.D' ||
      !codes.includes('P9.A') || !codes.includes('P9.B')) throw Error('Incomplete or duplicate acceptance criteria')
  return phases
}
