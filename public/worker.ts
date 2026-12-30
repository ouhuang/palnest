import { plan } from './plan.ts'
const matrix:Promise<number[][]> = fetch('/data/pairs.json').then(r=>r.json())
onmessage = async ({data}:MessageEvent<import("./types.ts").Roster>) => postMessage(plan({...data, pairs:await matrix}))
