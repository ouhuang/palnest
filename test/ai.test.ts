import test from 'node:test'
import assert from 'node:assert/strict'
import { AIError, cliArgs, decode, generate } from '../ai.ts'

const schema = {
  type:'object', additionalProperties:false, required:['focus','topic'],
  properties:{focus:{type:'integer',enum:[1,2]},topic:{type:'string',enum:['词条来源','留种性别']}}
}
const sample = {focus:2,topic:'留种性别'}

test('accepts plain, fenced, and structured CLI responses',()=>{
  const raw=JSON.stringify(sample)
  for(const v of [raw,'```json\n'+raw+'\n```',JSON.stringify({result:raw}),JSON.stringify({structured_output:sample})])
    assert.deepEqual(decode(v,schema),sample)
})
test('rejects unknown steps, unexpected keys and invalid CLI responses',()=>{
  for(const v of [{...sample,focus:3},{...sample,extra:1},null,{},'invalid'])
    assert.throws(()=>decode(JSON.stringify(v),schema),AIError)
})
test('checks nested roster names and traits before passing results to the UI',()=>{
  const roster={type:'object',required:['pets'],properties:{
    pets:{type:'array',items:{type:'object',required:['name','traits'],properties:{
      name:{enum:['天羽龙']},traits:{type:'array',items:{enum:['传说']}}
    }}}
  }}
  const valid={pets:[{name:'天羽龙',traits:['传说']}]}
  assert.deepEqual(decode(JSON.stringify(valid),roster),valid)
  valid.pets[0].traits.push('无效词条')
  assert.throws(()=>decode(JSON.stringify(valid),roster),AIError)
})
test('only named adapters can launch and CLI flags do not allow auto approvals',async()=>{
  for(const bad of ['__proto__','sh','constructor','codex --help','/bin/bash'])
    await assert.rejects(generate(bad,'test',schema),AIError)
  assert.ok(cliArgs('codex',schema).includes('read-only'))
  assert.ok(cliArgs('agy',schema).includes('{"toolPermission":"strict"}'))
  const claude=cliArgs('claude',schema)
  assert.equal(claude[claude.indexOf('--tools')+1],'')
})
