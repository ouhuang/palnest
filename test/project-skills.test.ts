import test from 'node:test'
import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {projectPrompt} from '../project-skills.ts'

for(const [task,names] of [
  ['parse',['pal-roster']],
  ['advice',['pal-breeding','pal-traits']],
  ['recommend',['pal-recommend','pal-traits']]
] as const){
  test('project skill routing for '+task,async()=>{
    const input={text:'天羽龙\n"母" /test',skill:'../../.env'}
    const prompt=await projectPrompt(task,input)
    assert.deepEqual(JSON.parse(prompt.split('\n').at(-1)!),input)
    const rules=prompt.slice(0,prompt.lastIndexOf('\n'))
    for(const name of ['pal-roster','pal-breeding','pal-traits','pal-recommend']){
      const source=await readFile(new URL('../.agents/skills/'+name+'/SKILL.md',import.meta.url),'utf8')
      const body=source.split('---').at(-1)!.trim()
      assert.ok(body)
      assert.equal(rules.includes(body),names.some(n=>n===name))
    }
    assert.ok(!rules.includes('description:'))
  })
}
