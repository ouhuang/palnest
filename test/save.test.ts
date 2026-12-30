import test from 'node:test'
import assert from 'node:assert/strict'
import {deflateSync} from 'node:zlib'
import {decompress} from 'ooz-wasm'
import {readFiles,unpack,byPlayer} from '../public/save.ts'
import dex from '../public/data/dex.json' with {type:'json'}

const uid='1'.repeat(32)
const n=(x:number)=>{const b=Buffer.alloc(4);b.writeInt32LE(x);return b}
const str=(x:string)=>Buffer.concat([n(x.length+1),Buffer.from(x+'\0')])
const tag=(name:string,type:string,payload:Buffer,...meta:Buffer[])=>Buffer.concat([str(name),str(type+'Property'),n(payload.length),n(0),...meta,Buffer.alloc(1),payload])
const slot=Buffer.concat([
  tag('CharacterID','Name',str('BOSS_SheepBall')),
  tag('Gender','Enum',str('EPalGenderType::Female'),str('EPalGenderType')),
  tag('PassiveSkillList','Array',Buffer.concat([n(1),str('MoveSpeed_up_1')]),str('NameProperty')),
  str('None')])
const slots=tag('SaveParameterArray','Struct',slot,str('PalIndividualCharacterSaveParameter'),Buffer.alloc(16))
const gvas=Buffer.concat([Buffer.from('GVAS'),tag('SaveParameterArray','Array',Buffer.concat([n(1),slots]),str('StructProperty'))])
function wrap(codec:string,data:Buffer){
  return Buffer.concat([n(gvas.length),n(codec==='PlZ2'?deflateSync(gvas).length:data.length),Buffer.from(codec),data])
}
test('locker file, both zlib modes and PlM with an uncompressed Kraken block',async()=>{
  for(const bytes of [gvas,wrap('PlZ1',deflateSync(gvas)),wrap('PlZ2',deflateSync(deflateSync(gvas))),
    wrap('PlM1',Buffer.concat([Buffer.from([204,6]),gvas]))]){
    const groups=await readFiles([new File([bytes],uid+'_dps.sav')],dex,decompress)
    assert.equal(groups[0].uid,uid)
    assert.deepEqual(groups[0].pets,[{pal:0,sex:1,traits:['灵活']}])
  }
})
test('owner groups stay separate and exclude unowned characters',()=>{
  const groups=byPlayer([{player:uid,name:'测试'},{owner:uid,CharacterID:'SheepBall'},
    {owner:uid,CharacterID:'unknown'},{CharacterID:'SheepBall'},
    {owner:'2'.repeat(32),CharacterID:'ChickenPal',skills:['ModTrait']}],dex)
  assert.equal(groups.length,2)
  assert.equal(groups[0].pets.length,1)
  assert.equal(groups[0].skipped,1)
  assert.equal(groups[1].unknown,1)
})
test('reject incorrect save types, excessive size, and truncated files',async()=>{
  await assert.rejects(readFiles([new File([gvas],'LevelMeta.sav')],dex,decompress))
  await assert.rejects(unpack(Buffer.alloc(3),decompress))
  await assert.rejects(unpack(Buffer.concat([n(600000000),n(1),Buffer.from('PlM1x')]),decompress))
  await assert.rejects(readFiles([new File([gvas.subarray(0,50)],uid+'_dps.sav')],dex,decompress))
})
