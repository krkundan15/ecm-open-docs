export const customer = 'CUST1001'
export const agreementId = 'AGR-204'
export const ref = { report:'BANK', month:'2026-11', generation:1, account:'ACCOUNT-A' }
export const agreement = {
  title:'Renewal agreement', folder:'Contracts',
  body:'Clause 7.2 · Give at least 60 calendar days of written notice before renewal.'
}
export function batch() {
  return {
    report:ref.report, month:ref.month, generation:1, totalCents:7600,
    layout:{ heading:'Synthetic statement', overlay:'Issued copy', font:'Test Sans' },
    controls:[
      { statement:'S-018', account:'ACCOUNT-A', count:2, cents:5600 },
      { statement:'S-019', account:'ACCOUNT-B', count:1, cents:2000 }
    ],
    pages:[
      { statement:'S-018', account:'ACCOUNT-A', number:2, cents:600, text:'Account fee' },
      { statement:'S-019', account:'ACCOUNT-B', number:1, cents:2000, text:'Other account' },
      { statement:'S-018', account:'ACCOUNT-A', number:1, cents:5000, text:'Opening amount' }
    ]
  }
}
