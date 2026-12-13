import { customers, digest } from './documents.js'

// Both the thumbnail and PDF are drawn from the same synthetic stationery.
function letter(customer, title, revision, product = 'ContentDesk') {
  const lines = [
    [40, 49, 17, 'Northline Bank', 2], [315, 48, 9, 'CUSTOMER RECORD', 1],
    [40, 112, 26, title, 3], [40, 140, 11, customer.name + '   /   ' + customer.id + '   /   Revision ' + revision, 1],
    [40, 196, 13, 'Record summary', 2],
    [40, 221, 11, `This synthetic record is provided for the ${product} banking demonstration.`, 1],
    [40, 239, 11, 'The details below are fictional and have no legal effect.', 1],
    [40, 289, 12, 'Customer', 2], [189, 289, 12, customer.name, 1],
    [40, 327, 12, 'Account type', 2], [189, 327, 12, customer.segment, 1],
    [40, 365, 12, 'Document', 2], [189, 365, 12, title, 1],
    [40, 403, 12, 'Status', 2], [189, 403, 12, revision === 1 ? 'Initial filing' : 'Revised filing', 1],
    [40, 503, 19, customer.name, 4], [40, 552, 9, 'SAMPLE ONLY    /    FOR TRAINING', 1]
  ]
  const stream = ['0.02 0.42 0.4 rg 40 530 380 2 re f 0.09 0.18 0.26 rg',
    ...lines.map(([x,y,size,t,font]) => `BT /F${font} ${size} Tf ${x} ${600-y} Td (${t}) Tj ET`)].join('\n')
  const objects = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Count 1 /Kids [3 0 R] >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 460 600] /Resources << /Font << /F1 5 0 R /F2 6 0 R /F3 7 0 R /F4 8 0 R >> >> /Contents 4 0 R >>',
    `<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`,
    ...['Helvetica','Helvetica-Bold','Times-Bold','Times-Italic'].map(font => `<< /Type /Font /Subtype /Type1 /BaseFont /${font} >>`)
  ]
  let pdf = '%PDF-1.4\n'
  let offsets = '0000000000 65535 f \n'
  objects.forEach((obj, i) => {
    offsets += String(pdf.length).padStart(10, '0') + ' 00000 n \n'
    pdf += `${i+1} 0 obj\n${obj}\nendobj\n`
  })
  pdf += `xref\n0 9\n${offsets}trailer\n<< /Size 9 /Root 1 0 R >>\nstartxref\n${pdf.length}\n%%EOF`
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 460 600"><rect width="460" height="600" fill="white"/><path d="M40 69H420" stroke="#03746b" stroke-width="2"/>${lines.map(([x,y,size,t,f]) => `<text x="${x}" y="${y}" font-family="${f>=3?'Georgia':'Arial'}" font-size="${size}" font-weight="${[2,3].includes(f)?700:400}" font-style="${f===4?'italic':'normal'}" fill="#172e42">${t}</text>`).join('')}</svg>`
  return { bytes: Buffer.from(pdf), svg }
}

const samples = [
  ['Power of Attorney', 'Legal', 3],
  ['Proof of Identity', 'Identity', 2],
  ['Account Statement', 'Financial', 1, 'csv'],
  ['Residential Address', 'Identity', 1],
  ['Loan Agreement', 'Legal', 2],
  ['Case Notes', 'Correspondence', 1, 'txt']
]
export const thumbnails = new Map()
export async function prepareSamples(repo, seed = true) {
  for (const [i, c] of customers.entries()) {
    const exists = seed ? new Set((await repo.list(c.id)).map(r => r.sk)) : null
    for (const [j, [title, category, count, ext='pdf']] of samples.slice(0, 6-i*2).entries()) {
      const id = 'ec000000-0000-4000-8000-0000000000' + i + j
      for (let base=0; base<count; base++) {
        const {bytes, svg} = ext === 'pdf' ? letter(c, title, base+1) : {
          bytes: Buffer.from(ext === 'csv' ? 'Sample customer,Month,Balance AUD\n'+c.id+',November,2400\n' :
            'Synthetic case notes for '+c.name+'\n\nAddress checked. Review customer authority before releasing records.')
        }
        if (svg) {
          thumbnails.set(digest(bytes), svg)
          // Existing revisions must keep their original bytes and matching preview.
          const historical = letter(c, title, base+1, 'CaseDesk')
          thumbnails.set(digest(historical.bytes), historical.svg)
        }
        if (seed && !exists.has(id + '#' + String(base+1).padStart(10,'0')))
          await repo.save(c.id, { id, base, title, category, filename: title + '.' + ext }, bytes)
      }
    }
  }
}
