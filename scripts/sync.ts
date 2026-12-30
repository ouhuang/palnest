import {execFile} from 'node:child_process'
import {mkdir, writeFile} from 'node:fs/promises'
import {existsSync} from 'node:fs'
import {promisify} from 'node:util'
import type {Dex} from '../public/types.ts'

interface Localized { InternalName:string; LocalizedNames:Record<string,string> }
interface Database {
  Version:string
  Pals:(Localized & {Name:string; Id:{PalDexNo:number;IsVariant:boolean}})[]
  BreedingGenderProbability:Record<string,{MALE:number}>
  PassiveSkills:(Localized & {IsStandardPassiveSkill:boolean;Rank:number;LocalizedDescriptions?:Record<string,string>})[]
}
interface Pair {
  Parent1InternalName:string
  Parent2InternalName:string
  ChildInternalName:string
  Parent1Gender:'MALE'|'FEMALE'|'WILDCARD'
}
const release='v1.23.2'
const base=`https://raw.githubusercontent.com/tylercamp/palcalc/${release}/`
const out=new URL('../public/data/',import.meta.url)
const run=promisify(execFile)
async function download(path:string){
  const {stdout}=await run('curl',['-fsSL','--retry','3','--max-time','45',base+path],
    {encoding:'buffer',maxBuffer:24*1024*1024})
  return stdout
}
const db:Database=JSON.parse((await download('PalCalc.Model/db.json')).toString())
const {Breeding:rows}:{Breeding:Pair[]}=JSON.parse((await download('PalCalc.Model/breeding.json')).toString())
const languages=['zh-Hans','zh-Hant','en','ja','ko']
function translations(values:Record<string,string>={}){
  return Object.fromEntries(languages.map(lang=>[lang,values[lang]||values.en||values['zh-Hans']||'']))
}
const aliases:Record<string,string>={ChickenPal_Gold:'黄金皮皮鸡',PlantSlime_Flower:'花叶泥泥'}
const pals:Dex['pals']=db.Pals.map(p=>{
  const id=p.InternalName
  if(!/^[A-Za-z0-9_]+$/.test(id))throw Error('Invalid pal ID')
  const names=translations(p.LocalizedNames)
  if(aliases[id]){
    const labels=id==='ChickenPal_Gold'?['黄金','黃金','Gold','金','황금']:['花','花','Flower','花','꽃']
    languages.forEach((lang,i)=>names[lang]=labels[i]+(lang==='en'?' ':'')+names[lang])
    names['zh-Hans']=aliases[id]
  }
  return {id,names,name:names['zh-Hans'],en:p.Name,
    no:String(p.Id.PalDexNo).padStart(3,'0')+(p.Id.IsVariant?'B':''),
    male:db.BreedingGenderProbability[id].MALE}
}).sort((a,b)=>a.no<b.no?-1:a.no>b.no?1:0)
const skills:Dex['skills']=db.PassiveSkills.filter(s=>s.IsStandardPassiveSkill).map(s=>({
  names:translations(s.LocalizedNames),descriptions:translations(s.LocalizedDescriptions),
  id:s.InternalName,name:s.LocalizedNames['zh-Hans'],rank:s.Rank,desc:s.LocalizedDescriptions?.['zh-Hans']||''
}))
const indices=new Map(pals.map((p,i)=>[p.id,i]))
const matrix=pals.map(()=>pals.map(()=>-1))
for(const row of rows){
  const a=indices.get(row.Parent1InternalName), b=indices.get(row.Parent2InternalName), c=indices.get(row.ChildInternalName)
  if(a===undefined||b===undefined||c===undefined)throw Error('Unknown breeding ID')
  if(row.Parent1Gender!=='FEMALE')matrix[a][b]=c
  if(row.Parent1Gender!=='MALE')matrix[b][a]=c
}
if(!pals.length||matrix.some(row=>row.includes(-1)))throw Error('Incomplete breeding matrix')
await mkdir(new URL('icons/',out),{recursive:true})
const queue=pals.values()
async function icons(){
  for(const {id} of queue){
    const file=new URL(`icons/${id}.png`,out)
    if(existsSync(file))continue
    const data=await download(`PalCalc.UI/Resources/Pals/${id}.png`)
    if(!data.subarray(0,8).equals(Buffer.from('89504e470d0a1a0a','hex')))throw Error('Invalid PNG: '+id)
    await writeFile(file,data)
  }
}
await Promise.all(Array.from({length:6},icons))
await writeFile(new URL('dex.json',out),JSON.stringify({pals,skills,version:db.Version}))
await writeFile(new URL('pairs.json',out),JSON.stringify(matrix))
console.log(release,db.Version,pals.length,skills.length,rows.length)
