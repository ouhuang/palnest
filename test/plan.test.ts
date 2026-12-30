import test from 'node:test'
import assert from 'node:assert/strict'
import { existsSync } from 'node:fs'
import {plan} from '../public/plan.ts'
import dex from '../public/data/dex.json' with {type:'json'}
import pairs from '../public/data/pairs.json' with {type:'json'}

const id = (name:string) => dex.pals.findIndex(x=>x.name===name)
const pet = (name:string,sex:number,...traits:string[]) => ({pal:id(name),sex,traits})
const solve = (roster:ReturnType<typeof pet>[],name:string,wanted:string[]=[]) => plan({roster,target:id(name),wanted,pairs})

test('all local icons exist, and both parent orientations are populated',()=>{
  assert.equal(dex.pals.length,301)
  assert.equal(dex.skills.length,125)
  for (const [i,pal] of dex.pals.entries()) {
    assert.ok(existsSync(new URL('../public/data/icons/'+pal.id+'.png',import.meta.url)))
    assert.equal(pairs[i].length,dex.pals.length)
    assert.ok(pairs[i].every(n=>Number.isInteger(n)&&dex.pals[n]))
  }
})
test('gender-specific offspring use the correct ordering',()=>{
  for(const [sex,target] of [[0,'幽巫狐'],[1,'炽巫猫']] as const) {
    const r=solve([pet('焰巫狐',1-sex),pet('暗巫猫',sex)],target)
    assert.equal(r.steps.length,1)
    assert.equal(r.steps[0].child.pal,id(target))
  }
})
test('same-sex parents cannot breed',()=>{
  assert.equal(solve([pet('焰巫狐',0),pet('暗巫猫',0)],'炽巫猫').result,undefined)
})
test('two-step inheritance keeps the correct sex and excludes unwanted traits',()=>{
  const r=solve([pet('天羽龙',0,'传说','神速'),pet('百合女王',1,'工匠精神'),pet('腾炎龙',0,'认真')],'阿努比斯',['传说','工匠精神','认真'])
  assert.equal(r.steps.length,2)
  assert.deepEqual(r.steps[0].child,{pal:id('金驰兽'),sex:1,traits:['传说','工匠精神'],step:1})
  assert.equal(r.steps[1].mother,r.steps[0].child)
  assert.deepEqual(r.result!.traits,['传说','工匠精神','认真'])
})
test('distinct individuals, absent traits, and already-owned targets',()=>{
  const roster=[pet('暗巫猫',1,'传说'),pet('暗巫猫',1,'神速'),pet('焰巫狐',0)]
  const r=solve(roster,'炽巫猫',['神速','认真'])
  assert.deepEqual(r.missing,['认真'])
  assert.equal(r.steps[0].mother.index,1)
  assert.deepEqual(r.result!.traits,['神速'])
  assert.equal(solve(roster,'暗巫猫',['传说']).result!.index,0)
})
test('unreachable and empty inputs do not produce a made-up result',()=>{
  assert.equal(solve([],'棉悠悠').result,undefined)
  assert.equal(solve([pet('天羽龙',0),pet('百合女王',1)],'枯星龙').result,undefined)
})
