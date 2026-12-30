import type {Dex,Player} from './types.ts'
type SaveFile=Pick<File,'name'|'size'|'arrayBuffer'>
type Decoder=(data:Uint8Array,size:number)=>Uint8Array|Promise<Uint8Array>
interface Character {
  player?:string; name?:string; owner?:string; CharacterID?:string; Gender?:string; skills?:string[]
  OwnerPlayerUId?:string; PlayerUId?:string; NickName?:string; raw?:Uint8Array; param?:Character
}

export async function readFiles(files:SaveFile[],dex:Dex,oodle:Decoder,progress:(index:number)=>void=()=>{}){
  const rows=[]
  const seen=new Set()
  for(const file of files){
    const uid=file.name.match(/^([0-9a-f]{32})_dps\.sav$/i)?.[1].toLowerCase()
    if(!uid&&!/^level\.sav$/i.test(file.name))throw Error('请选择 Level.sav 或原文件名为 32 位玩家 ID 加 _dps.sav 的次元箱文件。')
    if(seen.has(uid))throw Error('请勿同时选择同一存档的多个副本。')
    seen.add(uid)
    if(file.size>256*1024*1024)throw Error('单个存档超过 256 MiB。')
    progress(seen.size)
    const raw=await unpack(new Uint8Array(await file.arrayBuffer()),oodle)
    for(const item of readCharacters(raw,uid))rows.push(item)
  }
  return byPlayer(rows,dex)
}

const ascii=new TextDecoder(),wide=new TextDecoder('utf-16le')
const zero='0'.repeat(32)
function check(ok:unknown):asserts ok {if(!ok)throw Error('文件不完整或存档版本暂不支持。')}

async function inflate(data:Uint8Array,limit:number){
  const stream=new Blob([new Uint8Array(data)]).stream().pipeThrough(new DecompressionStream('deflate'))
  const chunks=[]
  let length=0
  for await(const chunk of stream){
    length+=chunk.length
    check(length<=limit)
    chunks.push(chunk)
  }
  const result=new Uint8Array(length)
  let pos=0
  for(const chunk of chunks){result.set(chunk,pos);pos+=chunk.length}
  return result
}

export async function unpack(data:Uint8Array,oodle:Decoder){
  if(ascii.decode(data.subarray(0,4))==='GVAS')return data
  if(ascii.decode(data.subarray(8,11))==='CNK')data=data.subarray(12)
  check(data.length>=12)
  const header=new DataView(data.buffer,data.byteOffset,data.length)
  const size=header.getUint32(0,true),packed=header.getUint32(4,true)
  if(Math.max(size,packed)>512*1024*1024)throw Error('解压后超过 512 MiB，请改用较小的世界备份。')
  check(size>4 && packed>0)
  const codec=ascii.decode(data.subarray(8,11))
  let raw
  if(codec==='PlZ'){
    const first=await inflate(data.subarray(12),data[11]===50?packed:size)
    raw=data[11]===50?await inflate(first,size):first
  }else if(codec==='PlM'){
    check(packed<=data.length-12)
    raw=await oodle(data.subarray(12,12+packed),size)
  }else throw Error('无法识别压缩格式，请选择 Level.sav 或玩家的 _dps.sav。')
  check(raw.length===size && ascii.decode(raw.subarray(0,4))==='GVAS')
  return raw
}

// Read only the character map or locker array. Skip unrelated UE properties
// by their declared sizes, without constructing a copy of the entire world.
class Reader {
  bytes:Uint8Array
  view:DataView
  pos:number
  constructor(bytes:Uint8Array){
    this.bytes=bytes
    this.view=new DataView(bytes.buffer,bytes.byteOffset,bytes.length)
    this.pos=0
  }
  int(){const v=this.view.getInt32(this.pos,true);this.pos+=4;return v}
  str(){
    const len=this.int()
    if(!len)return ''
    const start=this.pos
    this.pos+=len<0?-2*len:len
    check(Math.abs(len)<65536 && this.pos<=this.bytes.length)
    return (len<0?wide:ascii).decode(this.bytes.subarray(start,this.pos-(len<0?2:1)))
  }
  guid(){
    return Array.from({length:4},()=>(this.int()>>>0).toString(16).padStart(8,'0')).join('')
  }
  header(){
    const name=this.str()
    if(name==='None')return null
    const type=this.str(),size=this.int()
    this.pos+=4
    let inner
    if(type==='StructProperty'){inner=this.str();this.pos+=16}
    else if(type==='MapProperty'){this.str();this.str()}
    else if(['ArrayProperty','SetProperty','ByteProperty','EnumProperty'].includes(type))inner=this.str()
    else if(type==='BoolProperty')this.pos++
    if(this.bytes[this.pos++])this.pos+=16
    const end=this.pos+size
    check(size>=0 && end<=this.bytes.length)
    return {name,type,inner,end}
  }
  collection(name:string,type:string){
    const needle=new TextEncoder().encode(name+'\0')
    let i=4
    while((i=this.bytes.indexOf(needle[0],i))!==-1){
      if(this.view.getUint32(i-4,true)===needle.length && needle.every((b,k)=>this.bytes[i+k]===b)){
        this.pos=i-4
        const h=this.header()
        if(h?.type===type)return h
      }
      i++
    }
    throw Error('缺少 '+name+'，请检查是否选中了正确的世界或次元箱存档。')
  }
  fields(end:number,nested=false):Character{
    const row:Character & Record<string,unknown>=Object.create(null)
    while(this.pos<end){
      const h=this.header()
      if(!h)return row
      check(h.end<=end)
      const {name,type,inner}=h
      if(inner==='Guid' && ['PlayerUId','InstanceId','OwnerPlayerUId'].includes(name))row[name]=this.guid()
      if(['CharacterID','NickName','Gender'].includes(name) && ['NameProperty','StrProperty','EnumProperty'].includes(type))row[name]=this.str()
      if(name==='PassiveSkillList' && inner==='NameProperty'){
        const count=this.int()
        check(count>=0 && count<=128)
        row.skills=Array.from({length:count},()=>this.str())
      }
      if(name==='RawData' && inner==='ByteProperty'){
        const length=this.int()
        check(length>=0 && this.pos+length<=h.end)
        row.raw=this.bytes.subarray(this.pos,this.pos+length)
      }
      if(!nested && name==='SaveParameter' && type==='StructProperty' && inner==='PalIndividualCharacterSaveParameter'){
        row.param=this.fields(h.end,true)
      }
      check(this.pos<=h.end)
      this.pos=h.end
    }
    throw Error('无法读取角色属性。')
  }
}

export function readCharacters(bytes:Uint8Array,locker?:string){
  const r=new Reader(bytes)
  const h=locker?r.collection('SaveParameterArray','ArrayProperty'):r.collection('CharacterSaveParameterMap','MapProperty')
  if(!locker)check(r.int()===0)
  const count=r.int()
  check(count>=0 && count<=200000)
  if(locker)check(r.header()?.type==='StructProperty')
  const rows=[]
  for(let i=0;i<count;i++){
    if(locker){
      const value=r.fields(h.end)
      const pal=value.param||value
      if(pal.CharacterID && pal.CharacterID!=='None')rows.push({...pal,owner:locker})
    }else{
      const key=r.fields(h.end)
      const {raw}=r.fields(h.end)
      if(!raw?.length)continue
      const {param}=new Reader(raw).fields(raw.length)
      if(!param)continue
      if(param.OwnerPlayerUId && param.OwnerPlayerUId!==zero)rows.push({...param,owner:param.OwnerPlayerUId})
      else if(key.PlayerUId && key.PlayerUId!==zero)rows.push({player:key.PlayerUId,name:param.NickName})
    }
  }
  check(r.pos===h.end)
  return rows
}

export function byPlayer(rows:Character[],{pals,skills}:Dex){
  const groups=new Map<string,Player>()
  const ids=new Map(pals.map((p,i)=>[p.id.toLowerCase(),i]))
  const names=new Map(skills.filter(s=>s.id).map(s=>[s.id.toLowerCase(),s.name]))
  for(const row of rows){
    const uid=row.player||row.owner
    if(!uid||uid===zero)continue
    if(!groups.has(uid))groups.set(uid,{uid,name:'',pets:[],skipped:0,unknown:0})
    const group=groups.get(uid)!
    if(row.player){group.name=row.name||'';continue}
    const key=(row.CharacterID||'').toLowerCase().replace(/^(boss_|raid_|predator_)/,'')
    const pal=ids.get(key)
    if(pal===undefined){group.skipped++;continue}
    const traits=[]
    for(const id of row.skills||[]){
      if(!id||id==='None')continue
      const t=names.get(id.toLowerCase())
      if(t && traits.length<4)traits.push(t)
      else group.unknown++
    }
    const sex=['male','female'].indexOf(row.Gender?.split('::').at(-1)?.toLowerCase()??"")
    group.pets.push({pal,sex,traits})
  }
  return [...groups.values()].sort((a,b)=>b.pets.length-a.pets.length)
}
