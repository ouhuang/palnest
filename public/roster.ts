import type {Dex,Pet} from './types.ts'

const genders:Record<string,number>={'公':0,'雄':0,'♂':0,'母':1,'雌':1,'♀':1}
const pair=/(公母|母公|雌雄|雄雌|♂♀|♀♂|一公一母|一母一公)(?:各[一1]只?)?$/u
const separators=/[\s,，、;；:：。+|/()（）]+/u

export function normalizeRoster(text:string){
  return text.replaceAll('绵悠悠','棉悠悠').replace(/[\\＼]+/g,'\n').replace(/\uFE0F/g,'').trim()
}

// Match multi-word names before splitting the list on whitespace.
export function canonicalNames(text:string,{pals,skills}:Dex,language='zh-Hans'){
  const aliases=new Map<string,string>()
  for(const item of [...pals,...skills]){
    for(const alias of [item.name,...Object.values(item.names??{})]){
      if(alias)aliases.set(alias.normalize('NFKC').toLowerCase(),item.name)
    }
  }
  // 明鏡止水 names different skills in Traditional Chinese and Japanese.
  for(const item of [...pals,...skills]){
    const local=item.names?.[language]
    if(local)aliases.set(local.normalize('NFKC').toLowerCase(),item.name)
  }
  const pattern=[...aliases.keys()].sort((a,b)=>b.length-a.length)
    .map(n=>n.replace(/[.*+?^{}$()|[\]\\]/g,'\\$&')).join('|')
  if(!pattern)return text
  return text.normalize('NFKC').replace(new RegExp(pattern,'giu'),n=>aliases.get(n.toLowerCase())??n)
}

// A heading applies until the next heading. Expand pairs before attaching
// individual traits so both members receive the same explicitly shared traits.
export function parseList(text:string, {pals,skills}:Dex,language='zh-Hans') {
  const lookup=new Map<string,number>()
  pals.forEach(({name,no},pal)=>{
    lookup.set(name,pal)
    lookup.set(no,pal)
  })
  const traits=new Set(skills.map(s=>s.name))
  const rows:Pet[]=[]
  const invalid:string[]=[]
  let shared:string[]=[]
  let last:Pet[]=[]
  const parts=canonicalNames(normalizeRoster(text),{pals,skills},language)
    .replace(/\b(?:female|f)\b|メス|めす|암컷/gi,'♀').replace(/\b(?:male|m)\b|オス|おす|수컷/gi,'♂')
    .replace(/([♂♀])\s*\/\s*([♂♀])/g,'$1$2')
    .replace(/^我有(?:的帕鲁)?/,'')
    .split(/([^\s,，、;；:：。+|/()（）]+)[ \t]*[：:]/u)
  for(const [i,part] of parts.entries()){
    if(i%2 && traits.has(part)){
      if(shared.length&&!last.length)invalid.push(shared[0])
      shared=[part]
      last=[]
      continue
    }
    for(const token of part.split(separators).filter(Boolean)){
      if(last.length && traits.has(token)){
        for(const pet of last){
          if(!pet.traits.includes(token))pet.traits.push(token)
          if(pet.traits.length>4)throw Error(pals[pet.pal].name+' 的词条超过 4 个，请检查分隔符。')
        }
        continue
      }
      if(last.length===1 && last[0].sex===-1 && Object.hasOwn(genders,token)){
        last[0].sex=genders[token]
        continue
      }
      const both=token.match(pair)
      if(both){
        const name=token.slice(0,both.index).replace(/^#/,'')
        const origin=name?undefined:last[0]
        const pal=name?lookup.get(name):origin?.pal
        if(pal===undefined || (!name && (last.length!==1 || origin?.sex!==-1))){
          invalid.push(token)
          continue
        }
        if(origin)rows.pop()
        const first=genders[both[1].replaceAll('一','')[0]]
        last=[first,1-first].map(sex=>({pal,sex,traits:[...(origin?.traits??shared)]}))
        rows.push(...last)
        continue
      }
      const [,before,name,after]=token.match(/^([公母雄雌♂♀]?)#?(.+?)([公母雄雌♂♀]?)$/u)!
      const pal=lookup.get(name)
      if(pal===undefined || (before&&after&&genders[before]!==genders[after])){
        invalid.push(token)
        continue
      }
      last=[{pal,sex:genders[before||after]??-1,traits:[...shared]}]
      rows.push(...last)
    }
  }
  if(shared.length&&!last.length)invalid.push(shared[0])
  if(invalid.length) throw Error('未识别「'+invalid.slice(0,4).join('、')+'」，请用空格分开名字和词条，或点 AI 录入。')
  if(!rows.length) throw Error('请先输入帕鲁名称。')
  return rows
}
