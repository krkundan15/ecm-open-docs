import { readiness } from '../apps/api/operations/readiness.js'

if(import.meta.main)console.log(JSON.stringify(await readiness(6)))
