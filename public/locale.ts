import type {Dex,Roster} from './types.ts'

export const languages={'zh-Hans':'简体中文','zh-Hant':'繁體中文',en:'English',ja:'日本語',ko:'한국어'}
export type Language=keyof typeof languages

export function detectLanguage(preferences:readonly string[]):Language{
  for(const tag of preferences){
    if(/^zh\b/i.test(tag))return /^zh-(Hant|TW|HK|MO)\b/i.test(tag)?'zh-Hant':'zh-Hans'
    const lang=tag.split('-')[0].toLowerCase()
    if(lang==='en'||lang==='ja'||lang==='ko')return lang
  }
  return 'zh-Hans'
}

export function matches(query:string,...values:string[]){
  const key=(s:string)=>s.normalize('NFKC').toLowerCase().replaceAll('绵悠悠','棉悠悠')
  const q=key(query.trim())
  return values.some(v=>key(v).includes(q))
}

// Keep the solver's canonical names in memory, and persist only stable game IDs.
export function encodeRoster(state:Roster,dex:Dex){
  const ids=(traits:string[])=>traits.map(t=>dex.skills.find(s=>s.name===t)?.id??t)
  return JSON.stringify({
    version:2,target:dex.pals[state.target].id,wanted:ids(state.wanted),
    roster:state.roster.map(p=>({...p,pal:dex.pals[p.pal].id,traits:ids(p.traits)}))
  })
}
export function decodeRoster(value:string,dex:Dex):Roster{
  const data=JSON.parse(value)
  if(data.version!==2)return data
  const index=(id:string)=>dex.pals.findIndex(p=>p.id===id)
  const names=(ids:string[])=>ids.map(id=>dex.skills.find(s=>s.id===id)?.name??id)
  const state={target:index(data.target),wanted:names(data.wanted),
    roster:data.roster.map((p:{pal:string;sex:number;traits:string[]})=>({...p,pal:index(p.pal),traits:names(p.traits)}))}
  if(state.target<0||state.roster.some((p:{pal:number})=>p.pal<0))throw Error('Unknown Pal ID')
  return state
}
