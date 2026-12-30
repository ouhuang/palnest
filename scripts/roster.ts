import {openAsBlob} from 'node:fs'
import {readFile} from 'node:fs/promises'
import {basename} from 'node:path'
import {readFiles} from '../public/save.ts'

async function main(){
  const [uid,...paths]=process.argv.slice(2)
  if(!paths.length||!(uid==='--list'||/^[a-f0-9]{32}$/i.test(uid)))
    throw Error('用法：node scripts/roster.ts --list 或玩家ID Level.sav [玩家ID_dps.sav]')
  const dex=JSON.parse(await readFile(new URL('../public/data/dex.json',import.meta.url),'utf8'))
  const files=await Promise.all(paths.map(async path=>{
    const blob=await openAsBlob(path)
    return {name:basename(path),size:blob.size,arrayBuffer:()=>blob.arrayBuffer()}
  }))
  const players=await readFiles(files,dex,async(bytes,size)=>(await import('ooz-wasm')).decompressUnsafe(bytes,size))
  if(uid==='--list'){
    for(const p of players) console.log(p.uid,JSON.stringify(p.name),p.pets.length)
    return
  }
  const player=players.find(p=>p.uid===uid.toLowerCase())
  if(!player?.pets.length)throw Error('没有找到该玩家的帕鲁，请先使用 --list 检查。')
  for(const p of player.pets){
    const prefix=['公','母'][p.sex]||''
    console.log([prefix+dex.pals[p.pal].name,...p.traits].join(' '))
  }
  console.error(`已识别 ${player.pets.length} 只，跳过 ${player.skipped} 个角色、${player.unknown} 个词条。`)
}
main().catch(error=>{console.error(error.message);process.exitCode=1})
