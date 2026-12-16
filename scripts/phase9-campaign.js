import { campaign } from '../apps/api/operations/campaign.js'

if(import.meta.main)console.log(JSON.stringify(await campaign(process.argv[2],true)))
