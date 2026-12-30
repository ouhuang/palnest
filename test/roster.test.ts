import test from 'node:test'
import assert from 'node:assert/strict'
import {parseList} from '../public/roster.ts'
import {plan} from '../public/plan.ts'
import dex from '../public/data/dex.json' with {type:'json'}
import pairs from '../public/data/pairs.json' with {type:'json'}
const id=(name:string)=>dex.pals.findIndex(p=>p.name===name)
const solve=(text:string,target='阿努比斯',wanted:string[]=[])=>plan({pairs,roster:parseList(text,dex),target:id(target),wanted})

test('multiple names and traits, including repeated individuals',()=>{
  const pets=parseList('绵悠悠、企丸丸 公 认真，母企丸丸 神速 传说\n天羽龙♂',dex)
  assert.deepEqual(pets.map(p=>p.sex),[-1,0,1,0])
  assert.deepEqual(pets[2].traits,['神速','传说'])
  assert.throws(()=>parseList('棉悠悠、错别字',dex),/错别字/)
})
test('names alone yield a two-cross route and a direct option takes precedence',()=>{
  const route=solve('天羽龙 百合女王 腾炎龙')
  assert.equal(route.steps.length,2)
  assert.equal(route.result!.pal,id('阿努比斯'))
  assert.equal(solve('天羽龙 百合女王 腾炎龙 金驰兽').steps.length,1)
})
test('unknown sex never permits the same individual to fill both roles',()=>{
  assert.equal(solve('天羽龙').steps.length,0)
  const route=solve('天羽龙 百合女王 腾炎龙')
  const used=new Map()
  for(const {father,mother} of route.steps) for(const p of [father,mother]){
    if(p.index===undefined)continue
    if(used.has(p.index))assert.equal(used.get(p.index),p.sex)
    used.set(p.index,p.sex)
  }
})
test('known genders and requested traits are retained',()=>{
  const r=solve('公天羽龙 传说，母百合女王 工匠精神，公腾炎龙 认真','阿努比斯',['传说','工匠精神','认真'])
  assert.equal(r.steps[0].child.pal,id('金驰兽'))
  assert.equal(r.steps[0].child.sex,1)
  assert.equal(r.result!.traits.length,3)
})

test('trait headings, line continuations and mixed pair shorthand',()=>{
  const input="奉献精神：绵悠悠母、壶小象母、雪绵啾母、雷鸣鸟母、云海鹿母、梆梆鲶公母各一只、梅莉姆母\\\n慷慨就义：夜幕魔蝠公、闪丸王公、金盔仔公母、灵曦龙公、狱熙龙母"
  const rows=parseList(input,dex)
  assert.deepEqual(rows.map(p=>dex.pals[p.pal].name),[
    '棉悠悠','壶小象','雪绵啾','雷鸣鸟','云海鹿','梆梆鲶','梆梆鲶','梅莉姆',
    '夜幕魔蝠','闪丸王','金盔仔','金盔仔','灵曦龙','狱熙龙'
  ])
  assert.deepEqual(rows.map(p=>p.sex),[1,1,1,1,1,0,1,1,0,0,0,1,0,1])
  rows.forEach((p,i)=>assert.deepEqual(p.traits,[i<8?'奉献精神':'慷慨就义']))
})
test('pairs have independent traits and heading changes never leak',()=>{
  const pets=parseList('神速: 企丸丸 公母 认真；传说：天羽龙♀',dex)
  assert.deepEqual(pets.map(p=>p.traits),[['神速','认真'],['神速','认真'],['传说']])
  assert.notEqual(pets[0].traits,pets[1].traits)
  assert.throws(()=>parseList('神速：公母',dex))
  assert.throws(()=>parseList('神速：企丸丸公母不明',dex))
})

test('a single outside parent shortens the two-trait 磐甲龙 route from five to three crosses',()=>{
  const roster=parseList("奉献精神：绵悠悠母、壶小象母、雪绵啾母、雷鸣鸟母、云海鹿母、梆梆鲶公母各一只、梅莉姆母\\\n慷慨就义：夜幕魔蝠公、闪丸王公、金盔仔公母、灵曦龙公、狱熙龙母",dex)
  const input={pairs,roster,target:id('磐甲龙'),wanted:['慷慨就义','奉献精神']}
  assert.equal(plan(input).steps.length,5)
  assert.equal(plan({...input,allowHelpers:true,limit:2}).result?.traits.length===2,false)
  const {steps,result}=plan({...input,allowHelpers:true})
  assert.deepEqual(result?.traits,input.wanted)
  assert.deepEqual(steps.map(s=>dex.pals[s.child.pal].name),['雷冥鸟','唤夜兽','磐甲龙'])
  const extras=steps.flatMap(s=>[s.father,s.mother]).filter(p=>p.external)
  assert.deepEqual(extras.map(p=>p.pal),[id('唤冬兽')])
  assert.deepEqual(extras[0].traits,[])
  for(const {father,mother,child} of steps){
    assert.equal(father.sex,0)
    assert.equal(mother.sex,1)
    assert.equal(pairs[father.pal][mother.pal],child.pal)
    if(child!==result)assert.deepEqual(child.traits,['奉献精神'])
    assert.ok(child.traits.every(t=>father.traits.includes(t)||mother.traits.includes(t)))
  }
  for(const sex of [0,1]){
    const supplied=plan({...input,roster:[...roster,{pal:id('唤冬兽'),sex,traits:[]}]})
    assert.equal(supplied.steps.length,3)
    assert.deepEqual(supplied.result?.traits,input.wanted)
  }
})
test('outside helpers never supply absent traits or replace the starting roster',()=>{
  const input={pairs,roster:parseList('公天羽龙',dex),target:id('金驰兽'),allowHelpers:true}
  for(const wanted of [[],['传说']]){
    const route=plan({...input,wanted})
    assert.deepEqual(route.missing,wanted)
    assert.equal(route.steps[0].father.index,0)
    assert.equal(route.steps[0].mother.external,true)
    assert.deepEqual(route.result?.traits,[])
  }
})
