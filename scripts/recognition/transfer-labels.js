// Kept separate from both earlier draws. No strings are used as inference hints.
export const phrases=[
 'check last invoice','debit received','accept the credit','change the branch','account access','confirm this cost','cancel this order','check my account',
 'renewal pending','monthly debit','please issue forms','payment approved','review due date','fee refunded','sign the receipt','rent overdue',
 'card collected','charge confirmed','copy this page','direct deposit','cheque number','policy change','current balance','close the case',
 'office closed','late notice sent','branch change','check the amount','case pending','receive a cheque','account charge','accept the draft',
 'update my name','rent paid','address updated','verify the debit','payment overdue','agree to terms','order submitted','due tomorrow',
 'client approval','check the date','amount accepted','process a return','confirm the credit','change the terms','service request','reconcile charges',
 'correct the form','account balance','case completed','activate access','contract issued','cancel renewal','collect the file','send one copy',
 'monthly bill','post my letter','fee reversed','deposit returned','transfer funds','review needed','last reminder','payment due',
 'credit processed','collection date','check all entries','process new claim','accept delivery','access fee','final acceptance','issue credit',
 'receipt confirmed','customer service','change the payee','cancellation fee','collect the order','please cancel','verify the code','account confirmed'
]
const given=[
 'christian lucca marcella candice carter clare alec cecily',
 'timothy evelyn dane linda lee helen leah terrence',
 'fletcher monica duncan casey terry frances candace cody',
 'brice cleo scott lacey jessica grace connell casper',
 'andrew melissa mabel owen ian genevieve stella mark',
 'luciana celeste claudine clarabelle lacey lucille cedrick francesca',
 'candice nicole carol clemens nancy vincent marc richard',
 'lauren wendy opal teresa helena eliza ernie stanley',
 'bruce corey laurence megan cristina caroline chris zane',
 'clare james earl percy sienna clyde edwin cece'
].flatMap(row=>row.split(' '))
const last='fox reed ashford warren castro shea moore klein foxley black hawkins curtis cole finch pace ross dale green stone prince york clarke hoyt baker young reeves cohen mack curtis nelson coleman price grant morse chen park sands davis evans scott sharp fisher gordon'.split(' ')
export const names=given.map((t,i)=>i>=40&&i<48?t:t+' '+last[(i*19+11)%last.length])
