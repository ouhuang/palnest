import type {Roster,Route,Member,Step} from './types.ts'
type Input=Roster & {pairs:number[][];limit?:number}
interface State {
  pal:number; sex:number; mask:number; cost:number; penalty:number
  index?:number; father?:State|null; mother?:State|null
}
// States with the same species, sex and carried target traits have identical
// breeding options. Visit them in increasing order of the number of crosses.
export function plan(input:Input):Route {
  // First search both possible sexes. If separate branches require the same
  // owned individual to have opposite sexes, retry with that individual fixed.
  const route=search(input)
  const assigned=new Map()
  for(const {father,mother} of route.steps) {
    for(const pet of [father,mother]) {
      if(pet.index===undefined) continue
      if(assigned.has(pet.index) && assigned.get(pet.index)!==pet.sex){
        const alternatives=[0,1].map(sex=>plan({...input,roster:input.roster.map((p,i)=>
          i===pet.index?{...p,sex}:p)}))
        return alternatives.sort((a,b)=>
          (b.result?.traits.length??-1)-(a.result?.traits.length??-1)||a.steps.length-b.steps.length)[0]
      }
      assigned.set(pet.index,pet.sex)
    }
  }
  return route
}

function search({ pairs, roster, target, wanted, allowHelpers=false, limit = 8 }:Input):Route {
  const n = pairs.length
  // Without a supplied target trait, track roster ancestry separately so
  // two unrelated helpers cannot displace a route starting with an owned pet.
  const ancestry=allowHelpers && !roster.some(p=>p.traits.some(t=>wanted.includes(t)))
  const masks = 1 << (ancestry?1:wanted.length)
  const full = masks - 1
  const layers:State[][][] = []
  const seen = [new Map<number,State>(), new Map<number,State>()]
  const key = (pal:number, mask:number) => pal * masks + mask
  const count = (mask:number) => mask.toString(2).replaceAll('0','').length
  let best:State|undefined
  let available = 0
  for (let cost = 0; cost <= limit; cost++) {
    const layer:State[][] = [[], []]
    layers.push(layer)
    function add(pal:number,sex:number,mask:number,penalty:number,father:State|null,mother:State|null,index?:number) {
      const k = key(pal, mask)
      let state = seen[sex].get(k)
      if (state && (state.cost < cost || state.penalty < penalty ||
          (state.penalty === penalty && (cost || !sex)))) return
      if (!state) {
        state = { pal, sex, mask, cost, penalty }
        seen[sex].set(k, state)
        layer[sex].push(state)
      }
      Object.assign(state, { penalty, father, mother, index })
    }
    if (!cost) {
      roster.forEach(({pal, sex, traits}, index) => {
        const mask = ancestry ? 1 : wanted.reduce((v,t,i) => traits.includes(t) ? v | (1<<i) : v, 0)
        available |= mask
        for(const side of sex===-1?[0,1]:[sex]){
          const penalty=traits.length-(ancestry?0:count(mask))+(sex===-1?10:0)
          add(pal,side,mask,penalty,null,null,index)
        }
      })
      if(allowHelpers && roster.length){
        // Helpers have no requested traits. Never assume the goal is on hand.
        // One helper costs more than all tie-break penalties on an 8-step path.
        for(let pal=0;pal<n;pal++){
          if(pal===target)continue
          for(const sex of [0,1])add(pal,sex,0,1000,null,null)
        }
      }
    } else {
      for (let f = 0; f < cost; f++) {
        const mothers = layers[cost - 1 - f][1]
        for (const father of layers[f][0]) {
          const row = pairs[father.pal]
          for (const mother of mothers) {
            if(!father.cost && !mother.cost && father.index===mother.index) continue
            const child = row[mother.pal]
            const mask = father.mask | mother.mask
            const extra = father.penalty + mother.penalty +
              (allowHelpers ? (father.cost?count(father.mask):0)+(mother.cost?count(mother.mask):0) : 0)
            // Only one sex is needed for the final egg. Intermediate
            // offspring can be hatched repeatedly to get either sex.
            add(child, 0, mask, extra, father, mother)
            add(child, 1, mask, extra, father, mother)
          }
        }
      }
    }
    for (const state of layer.flat()) {
      if (state.pal !== target || (ancestry && !state.mask)) continue
      if (!best || count(state.mask) > count(best.mask) ||
          (count(state.mask) === count(best.mask) && state.cost === best.cost && state.penalty < best.penalty))
        best = state
    }
    if (best?.mask === available || (!layer[0].length && !layer[1].length && !cost)) break
    if (!cost && (!layer[0].length || !layer[1].length)) break
  }
  const traits = (mask:number) => wanted.filter((_,i) => mask & (1<<i))
  const steps:Step[] = []
  const produced = new Map<State,Member>()
  function visit(node:State):Member {
    if (!node.cost && node.index===undefined) return {pal:node.pal,sex:node.sex,external:true,traits:[]}
    if (!node.cost) return { ...roster[node.index!], sex:node.sex,index:node.index }
    if (produced.has(node)) return produced.get(node)!
    const father = visit(node.father!)
    const mother = visit(node.mother!)
    const child = { pal:node.pal, sex:node === best ? null : node.sex, traits:ancestry?[]:traits(node.mask), step:steps.length + 1 }
    steps.push({ father, mother, child })
    produced.set(node, child)
    return child
  }
  const result = best && visit(best)
  // Only pass a trait through an intermediate if no direct parent supplies it.
  const required=new Map<Member,Set<string>>()
  if(result)required.set(result,new Set(result.traits))
  for(const {father,mother,child} of steps.toReversed()){
    child.traits=[...(required.get(child)??[])]
    for(const trait of child.traits){
      const sources=[father,mother].filter(p=>p.traits.includes(trait))
      if(sources.some(p=>!p.step))continue
      const source=sources[0]
      if(!source)continue
      if(!required.has(source))required.set(source,new Set())
      required.get(source)!.add(trait)
    }
  }
  const missing = ancestry ? [...wanted] : traits(full & ~available)
  const unmatched = ancestry ? [] : traits(available & ~(best?.mask || 0))
  const suggestions = []
  if (!result) {
    for (const pet of roster.flatMap(p=>p.sex===-1?[{...p,sex:0},{...p,sex:1}]:[p])) {
      for (let other = 0; other < n; other++) {
        if (other === target) continue
        if ((pet.sex ? pairs[other][pet.pal] : pairs[pet.pal][other]) === target)
          suggestions.push({ pet, other })
        if (suggestions.length === 3) break
      }
      if (suggestions.length === 3) break
    }
  }
  return {steps, result, missing, unmatched, suggestions}
}
