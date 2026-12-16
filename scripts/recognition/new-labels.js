// A second draw, disjoint from development. Style assignment rotates by row.
export const phrases=[
 'check my invoice','sign each sheet','correct the error','charge the card','credit my bill','process receipts','cancel the offer','pay in cash',
 'fee for service','notice received','deduct expenses','check the price','licence expiry','accept the change','send the notice','confirm receipt',
 'review details','email reminder','make a payment','provide evidence','member details','return this form','need more time','new payment date',
 'contact the bank','access restored','accept my claim','office location','cheque enclosed','card accepted','closed account','account owner',
 'weekly transfer','refund pending','fee applied','renew on monday','authorised limit','renew my policy','amend my details','urgent review',
 'cancel my order','invoice approved','new branch code','early payout','process transfer','change the fee','service period','annual certificate',
 'please correct','circle the entry','customer copy','check the value','access request','recent activity','credit note','copy requested',
 'return the funds','apply the rebate','pay every month','enter the date','sign the letter','item returned','remove the fee','keep this form',
 'check the status','cheque clearance','discount applied','change the date','decline payment','select a card','cash deposit','contract details',
 'due on receipt','charge declined','current licence','amend the record','policy update','excess payment','check each box','confirm the case',
 'payment issued','extend the lease','move on friday','register today','new rental terms','funds deposited','expiry reminder','order pending',
 'case received','debit accepted','account review','record change','service fee due','accept my card','cancel the debit','pay the balance',
 'check the offer','copy enclosed','acceptance date','clear the amount','renewal accepted','collect receipt','credit the total','payment cancelled',
 'verify account','correct address','process the case','monthly credit','update my record','receipt checked','pay by card','new office hours',
 'new interest rate','please respond','payment method','amend the order','early deposit','review the terms','the fee is due','send a reminder'
]
const given=[
 'carina claudia charlie cecily cooper cedric connell caitlin',
 'gracie vincent eric brice lucia rachel alice nicola',
 'janet mary edgar paula leon dale pauline eva',
 'mercedes jacob gavin elise zac connie grace dean',
 'annette harold laura dylan nina gene peter brenda',
 'cecille clarissa enrico christie francesco lucey celina candace',
 'alex monty olga helen olivia emily lucien leonard',
 'nancy victor clark caleb cedra colton bruce martin',
 'liam roland ernest sandy lydia henry edith diane',
 'alec jordan marcie esther jessica lucas enid daphne',
 'cathy tricia celine marco becca marcel charles connor',
 'barbara shelley heidi glenda stuart nathan estella arnold',
 'felix elaine charlotte ian vivian linda erika keith',
 'blake sasha ryan tony george molly robert max',
 'celia carl clarence ciara cassandra colin felice trent'
].flatMap(row=>row.split(' '))
const family='price ford greene marshall crane cook cross dean bishop royce meyer cote hicks lewis beck grant rice cooper white taylor park clarke evans mace wood chandler foster knight pierce vance morse hale stone cole gray vickers riggs finch flores sharp reed'.split(' ')
export const names=given.map((first,i)=>[5,11].includes(Math.floor(i/8))?first:first+' '+family[(i*13+4)%family.length])
