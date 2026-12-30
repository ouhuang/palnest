import test from 'node:test'
import assert from 'node:assert/strict'
import {languages,detectLanguage,encodeRoster,decodeRoster,matches} from '../public/locale.ts'
import {parseList} from '../public/roster.ts'
import {messages} from '../public/messages.ts'
import dex from '../public/data/dex.json' with {type:'json'}

test('detect locale, prefer supported browser languages and match across scripts',()=>{
  assert.equal(detectLanguage(['fr-FR','zh-TW']),'zh-Hant')
  assert.equal(detectLanguage(['zh-Hans-SG']),'zh-Hans')
  assert.equal(detectLanguage(['ja-JP']),'ja')
  assert.ok(matches('ＬＡＭＢ',...Object.values(dex.pals[0].names)))
  for(const row of Object.values(messages)){
    assert.equal(row.length,5)
    for(const text of row)assert.deepEqual(text.match(/\{\d+\}/g)?.sort(),row[0].match(/\{\d+\}/g)?.sort())
  }
})

test('every localized name round-trips in its locale, including 明鏡止水',()=>{
  for(const locale of Object.keys(languages) as (keyof typeof languages)[]){
    const list=dex.pals.map(p=>p.names[locale]+'♀').join(', ')
    assert.deepEqual(parseList(list,dex,locale).map(p=>p.pal),dex.pals.map((_,i)=>i))
    const grouped=dex.skills.map(s=>s.names[locale]+': Lamball male').join('\n')
    assert.deepEqual(parseList(grouped,dex,locale).map(p=>p.traits),dex.skills.map(s=>[s.name]))
    assert.ok(dex.skills.every(s=>s.descriptions[locale]))
  }
})

test('mixed names and legacy roster survive ID migration and dex reordering',()=>{
  const roster=parseList('Serious: 绵悠悠母、モコロン♂、도로롱公母各一只',dex)
  assert.deepEqual(roster.map(p=>p.sex),[1,0,0,1])
  const old={target:0,wanted:['认真'],roster}
  const encoded=encodeRoster(decodeRoster(JSON.stringify(old),dex),dex)
  assert.ok(!encoded.includes('认真'))
  assert.deepEqual(decodeRoster(encoded,dex),old)
  const reversed=decodeRoster(encoded,{...dex,pals:dex.pals.toReversed()})
  assert.equal(reversed.target,dex.pals.length-1)
  assert.equal(reversed.roster[0].pal,reversed.target)
})
