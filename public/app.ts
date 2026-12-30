import type {Pet,Dex,Roster,Advice,Step,Member,Route,Player} from './types.ts'
import {parseList} from './roster.ts'
import {t as tr,locale,initLanguage,errorText} from './i18n.ts'
import {encodeRoster,decodeRoster,matches} from './locale.ts'
type Batch={pets:Pet[];text:string}
type Controls={
  popup:HTMLDialogElement; portrait:HTMLImageElement; player:HTMLSelectElement
  names:HTMLTextAreaElement; source:HTMLTextAreaElement; quick:HTMLFormElement
} & Record<'helpers'|'search'|'query'|'dex-search'|'files'|'world',HTMLInputElement>
type Control<K extends string>=K extends keyof Controls?Controls[K]:K extends 'probe'|'advice'|'parse'?HTMLButtonElement:HTMLElement
const $ = <K extends string>(id:K) => document.getElementById(id) as Control<K>
const paths:Record<string,string> = {
  route:'M8 6h9a4 4 0 0 1 0 8H7a3 3 0 0 0 0 6h8 M8 6a3 3 0 1 1-6 0 3 3 0 1 1 6 0 M15 17l4 3-4 3',
  book:'M12 6Q8 3 2 5v15q5-2 10 0 5-2 10 0V5q-6-2-10 1v14',
  search:'M18 10a8 8 0 1 1-16 0 8 8 0 1 1 16 0 M16 16l6 6',
  stars:'M10 4q1 9 8 9-7 1-8 9-1-8-8-9 7 0 8-9Z M19 1v7 M15.5 4.5h7',
  x:'M6 6l12 12M6 18 18 6',plus:'M5 12h14M12 5v14',down:'M6 9l6 6 6-6',
  arrow:'M3 12h18m-6-6 6 6-6 6',target:'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0 M17 12a5 5 0 1 1-10 0 5 5 0 1 1 10 0M12 12h.1',
  pen:'M15 5l4 4M4 16l-1 5 5-1L21 7q2-2-1-4t-4 1Z',
  check:'M4 12l5 5L20 6',swap:'M3 8h17l-4-4m5 12H4l4 4'
}
const icon = (key:string) => `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${paths[key]}"/></svg>`
document.querySelectorAll<HTMLElement>('[data-i]').forEach(el=>el.outerHTML=icon(el.dataset.i!))
const dex:Dex=await fetch('/data/dex.json').then(r=>r.json())
const {skills}=dex
const pals=dex.pals.map(p=>({...p}))
const skillByName=new Map(skills.map(s=>[s.name,s]))
const label=(name:string)=>skillByName.get(name)?.names?.[locale]||name
const join=(names:string[])=>names.map(label).join(locale==='en'||locale==='ko'?', ':'、')
function localize(){
  pals.forEach((p,i)=>p.name=p.names?.[locale]||dex.pals[i].name)
}
initLanguage(()=>{
  localize()
  badge()
  render()
  if(!$('dex').hidden)gallery($('gallery'),$('dex-search').value)
})
localize()
const rankedSkills = skills.toSorted((a,b)=>b.rank-a.rank)
const id = (n:string) => dex.pals.findIndex(p=>p.name===n)
const pic = (pal:number) => `/data/icons/${pals[pal].id}.png`
const sex = (s:number|null) => s===null ? '' : s===-1 ? `<small>${tr('性别待定')}</small>` : `<b class="sex s${s}" aria-label="${s?tr('母'):tr('公')}">${s?'♀':'♂'}</b>`
const avatar = (pal:number) => `<img class="avatar" src="${pic(pal)}" alt="">`
const trait = (t:string) => {
  const rank = skills.find(s=>s.name===t)?.rank ?? 0
  return `<span class="tag r${rank}">${label(t)}</span>`
}
const demo:Roster = {
  roster:([
    ['天羽龙',0,'传说','神速'],['百合女王',1,'工匠精神'],['腾炎龙',0,'认真'],
    ['企丸丸',1,'工作狂','积极思维'],['棉悠悠',0,'顽强肉体'],['火绒狐',1,'凶猛','勇敢']
  ] as [string,number,...string[]][]).map(([name,sex,...traits])=>({pal:id(name),sex,traits})),
  target:id('阿努比斯'),wanted:['传说','工匠精神','认真']
}
const storageKey='palnest-roster-v2'
const stored=localStorage.getItem(storageKey)??localStorage.getItem('pal-nest-v1.23.2')
const own:Roster=stored?decodeRoster(stored,dex):{roster:[],target:id('阿努比斯'),wanted:[]}
let state=stored?own:demo
const popup = $('popup')
const panel = $('panel')
function show(title:string,html:string) {
  $('heading').textContent=title
  panel.innerHTML=html
  if (!popup.open) popup.showModal()
  popup.scrollTop=0
  panel.querySelector<HTMLElement>('[autofocus]')?.focus()
}
$('close').onclick=()=>popup.close()
let demoTarget=false, demoTraits=false
function personal(){
  if(state===demo){
    if(demoTarget) own.target=demo.target
    if(demoTraits) own.wanted=[...demo.wanted]
    state=own
  }
}
function importList(){
  const field=$('names')
  const feedback=$('feedback')
  const text=field.value
  let rows
  try {rows=parseList(text,dex,locale)}
  catch(e){
    feedback.className='error'
    feedback.textContent=e instanceof Error?errorText(e.message):tr('操作失败')
    field.focus()
    return false
  }
  personal()
  const start=own.roster.length
  own.roster.push(...rows)
  field.value=''
  $('search').value=''
  render()
  $('pets').scrollTop=$('pets').scrollHeight
  feedback.className=''
  feedback.innerHTML=`${tr('已加入 {0} 只帕鲁',rows.length)}<button type="button">${tr('撤销')}</button>`
  feedback.querySelector('button')!.onclick=()=>{
    own.roster.splice(start,rows.length)
    field.value=text
    render()
  }
  return true
}
$('quick').onsubmit=e=>{e.preventDefault();importList()}
$('names').onkeydown=e=>{
  if((e.metaKey||e.ctrlKey)&&e.key==='Enter') {e.preventDefault();importList()}
}
function mode() {
  $('mode').innerHTML=state===demo
    ? `<span>${tr('示例阵容')}</span><button id="switch">${icon('swap')}${tr('切换到我的阵容')}</button>`
    : `<span>${tr('已保存到本机')}</span><button id="switch">${icon('swap')}${tr('查看示例')}</button>`
  $('switch').onclick=()=>{state=state===demo?own:demo;$('search').value='';render()}
}
function render() {
  $('feedback').textContent=''
  if (state===own) localStorage.setItem(storageKey,encodeRoster(own,dex))
  mode()
  list()
  const {target,wanted}=state
  $('number').textContent='#'+pals[target].no
  $('portrait').src=pic(target)
  $('choose').innerHTML=pals[target].name+icon('down')
  $('wanted').innerHTML=wanted.map(t=>trait(t)).join('')+`<button id="traits" aria-label="${tr('编辑目标词条')}">${icon(wanted.length===4?'pen':'plus')}${wanted.length?'':tr('选择词条')}</button>`
  $('traits').onclick=()=>pickTraits(wanted,values=>{if(state===demo)demoTraits=true;state.wanted=values;popup.close();render()})
  calculate()
}
function list() {
  $('count').textContent=String(state.roster.length)
  const query=$('search').value.trim().replaceAll('绵悠悠','棉悠悠').toLowerCase()
  $('pets').innerHTML=state.roster.map(({pal,sex:s,traits},i)=>{
    const p=pals[pal]
    if(!matches(query,p.name,p.en,p.no,...Object.values(p.names??{}),...traits.flatMap(t=>[t,...Object.values(skillByName.get(t)?.names??{})])))return ''
    return `<button class="pet" data-index="${i}">${avatar(pal)}<span><strong>${p.name}${sex(s)}</strong><span class="tags">${traits.map(trait).join('')||tr('无词条')}</span></span>${icon('pen')}</button>`
  }).join('')||`<p class="empty">${query?tr('没有匹配的帕鲁'):tr('在上方输入名字即可一次添加多只。')}</p>`
}
$('search').oninput=list
$('pets').onclick=e=>{
  const btn=(e.target as Element).closest<HTMLElement>('[data-index]')
  if(btn) edit(structuredClone(state.roster[Number(btn.dataset.index)]),Number(btn.dataset.index))
}
$('choose').onclick=()=>pickPal(pal=>{if(state===demo)demoTarget=true;state.target=pal;popup.close();render()})
$('add').onclick=()=>pickPal(pal=>edit({pal,sex:0,traits:[]}))
function gallery(el:HTMLElement,query='') {
  query=query.trim().toLowerCase().replaceAll('绵悠悠','棉悠悠')
  el.innerHTML=pals.map((p,i)=>matches(query,p.name,p.no,p.en,...Object.values(p.names??{}))?
    `<button data-pal="${i}"><img loading="lazy" src="${pic(i)}" alt=""><small>#${p.no}</small>${p.name}</button>`:'').join('')||`<p>${tr('未找到帕鲁')}</p>`
}
function pickPal(next:(pal:number)=>void) {
  show(tr('选择帕鲁'),`<input type="search" id="query" autofocus placeholder="${tr('搜索中文名、英文名或编号')}" aria-label="${tr('搜索帕鲁')}"><div class="grid" id="select"></div>`)
  const el=$('select')
  gallery(el)
  $('query').oninput=e=>gallery(el,(e.target as HTMLInputElement).value)
  el.onclick=e=>{const b=(e.target as Element).closest<HTMLElement>('[data-pal]');if(b)next(Number(b.dataset.pal))}
}
function pickTraits(current:string[],done:(ts:string[])=>void,back?:()=>void) {
  const values=[...current]
  show(tr('选择被动词条'),`<input type="search" id="query" autofocus placeholder="${tr('搜索名称或效果，例如 工作速度')}" aria-label="${tr('搜索词条')}">
    ${back?'':`<div id="recommend"><select aria-label="${tr('目标用途')}"><option>${tr('战斗')}</option><option>${tr('打工')}</option><option>${tr('坐骑')}</option></select><button class="plain" type="button">${tr('AI 推荐词条')}</button></div><small id="recommend-status" role="status"></small>`}
    <div id="picked" class="tags"></div><div class="skills"></div><div class="actions">${back?`<button id="back">${tr('返回')}</button>`:''}<button class="primary" id="done"></button></div>`)
  function draw() {
    $('picked').innerHTML=values.map(t=>`<button data-t="${t}">${trait(t)} ×</button>`).join('')||tr('不指定词条')
    const query=$('query').value.trim()
    panel.querySelector<HTMLElement>('.skills')!.innerHTML=rankedSkills.filter(s=>matches(query,s.name,s.desc,...Object.values(s.names??{}),...Object.values(s.descriptions??{}))).map(s=>{
      const selected=values.includes(s.name)
      return `<button data-t="${s.name}" aria-pressed="${selected}" ${!selected&&values.length===4?'disabled':''}>${trait(s.name)}<small>${s.descriptions?.[locale]||s.desc}</small>${selected?icon('check'):''}</button>`
    }).join('')||tr('没有匹配的词条')
    $('done').textContent=tr('确定（{0}/4）',values.length)
  }
  const toggle=(e:Event)=>{
    const t=(e.target as Element).closest<HTMLElement>('[data-t]')?.dataset.t
    if (!t) return
    if (values.includes(t)) values.splice(values.indexOf(t),1)
    else if(values.length<4) values.push(t)
    draw()
  }
  panel.querySelector<HTMLElement>('.skills')!.onclick=toggle
  $('picked').onclick=toggle
  $('query').oninput=draw
  $('done').onclick=()=>done(values)
  if(back)$('back').onclick=back
  else {
    const bar=$('recommend')
    const select=bar.querySelector('select')!
    const button=bar.querySelector('button')!
    const hint=$('recommend-status')
    const traits=[...new Set(state.roster.flatMap(p=>p.traits))]
    hint.textContent=traits.length?tr('从当前阵容已有的词条中推荐，点击确定后应用。'):tr('请先为阵容中的帕鲁录入词条。')
    button.disabled=!traits.length
    button.onclick=async()=>{
      button.disabled=select.disabled=true
      hint.textContent=labels[provider]+' '+tr('正在筛选…')
      const text=JSON.stringify({goal:['战斗','打工','坐骑'][select.selectedIndex],target:dex.pals[state.target].name,traits})
      try{
        const result:{traits:string[]}=await request('recommend',text)
        if(!bar.isConnected||!popup.open)return
        hint.textContent=result.traits.length?tr('推荐')+' '+join(result.traits):tr('已有词条中没有合适的搭配。')
        if(result.traits.length){
          const use=document.createElement('button')
          use.className='plain'
          use.textContent=tr('采用推荐')
          use.onclick=()=>{
            values.splice(0,values.length,...result.traits)
            draw()
            hint.textContent=tr('已选中推荐词条，点击确定后计算路线。')
          }
          hint.append(use)
        }
      }catch(e){hint.textContent=e instanceof Error?errorText(e.message):tr('推荐失败')}
      finally{button.disabled=select.disabled=false}
    }
    select.onchange=()=>{hint.textContent=tr('从当前阵容已有的词条中推荐。')}
  }
  draw()
}
function edit(pet:Pet,index=-1,batch?:Batch) {
  const again=()=>edit(pet,index,batch)
  const adding=index===-1
  show(batch?tr('核对 AI 录入'):adding?tr('添加到个人阵容'):state===demo?tr('编辑示例（仅本次有效）'):tr('编辑帕鲁'),`
    <button class="selectpet" id="change">${avatar(pet.pal)}${pals[pet.pal].name}${icon('down')}</button>
    <fieldset><legend>${tr('性别')}</legend>${[tr('待定'),tr('公')+' ♂',tr('母')+' ♀'].map((v,j)=>`<label><input type="radio" name="sex" value="${j-1}" ${pet.sex===j-1?'checked':''}>${v}</label>`).join('')}</fieldset>
    <p>${tr('被动词条')}</p><button class="outline" id="change-traits">${pet.traits.map(trait).join('')||tr('选择词条')}${icon('pen')}</button>
    <div class="actions">${adding?'':`<button id="del" class="danger">${tr('删除')}</button>`}<button class="primary" id="save">${tr('保存')}</button></div>`)
  $('change').onclick=()=>pickPal(p=>{pet.pal=p;again()})
  panel.querySelectorAll('input').forEach(input=>input.onchange=()=>pet.sex=+input.value)
  $('change-traits').onclick=()=>pickTraits(pet.traits,ts=>{pet.traits=ts;again()},again)
  function apply(value?:Pet) {
    if(adding && !batch) personal()
    const rows=batch?.pets||state.roster
    if(adding && value) rows.push(value)
    else rows.splice(index,1,...(value?[value]:[]))
    if(batch) return review(batch)
    popup.close()
    $('search').value=''
    render()
  }
  if(!adding)$('del').onclick=()=>{if(confirm(tr('移除这只帕鲁？')))apply()}
  $('save').onclick=()=>{apply(pet)}
}
function navigate(dex:boolean) {
  $('dex').hidden=!dex
  $('workspace').hidden=dex
  $(dex?'catalog':'planner').setAttribute('aria-current','page')
  $(dex?'planner':'catalog').removeAttribute('aria-current')
  if(dex) gallery($('gallery'),$('dex-search').value)
}
$('catalog').onclick=()=>navigate(true)
$('planner').onclick=()=>navigate(false)
$('dex-search').oninput=e=>gallery($('gallery'),(e.target as HTMLInputElement).value)
$('gallery').onclick=e=>{
  const b=(e.target as Element).closest<HTMLElement>('[data-pal]')
  if(!b)return
  const pal=Number(b.dataset.pal)
  show(pals[pal].name,`<div class="selectpet">${avatar(pal)}#${pals[pal].no} · ${pals[pal].en}</div><div class="actions"><button id="collect">${tr('添加到阵容')}</button><button id="aim" class="primary">${tr('设为目标')}</button></div>`)
  $('collect').onclick=()=>{navigate(false);edit({pal,sex:0,traits:[]})}
  $('aim').onclick=()=>{if(state===demo)demoTarget=true;state.target=pal;popup.close();navigate(false);render()}
}

const helperMode=$('helpers')
helperMode.checked=localStorage.getItem('palnest-helpers')!=='off'
helperMode.onchange=()=>{
  localStorage.setItem('palnest-helpers',helperMode.checked?'on':'off')
  calculate()
}
let worker:Worker
function calculate() {
  worker?.terminate()
  $('summary').textContent=''
  $('output').innerHTML=`<p class="empty">${tr('正在核对亲本组合…')}</p>`
  if(!state.roster.length) {
    $('output').innerHTML=`<p class="empty">${tr('先录入已有的帕鲁。选择目标后，这里会显示每一步的亲本、子代和需要保留的词条。')}</p>`
    return
  }
  worker=new Worker('/worker.js',{type:'module'})
  worker.onerror=()=>$('output').textContent=tr('无法读取配种表，请重新同步数据。')
  worker.onmessage=({data})=>drawRoute(data)
  worker.postMessage({...state,allowHelpers:helperMode.checked})
}
$('calculate').onclick=()=>{if($('names').value.trim()){if(!importList())return}else calculate();document.querySelector('.routes')!.scrollIntoView({block:'nearest'})}
function member(pet:Member) {
  const name=pals[pet.pal].name
  const same=state.roster.filter(p=>p.pal===pet.pal).length>1
  return `<div class="member">${avatar(pet.pal)}<div><strong>${name}${sex(pet.sex)}</strong>
    <small class="${pet.external?'needed':''}">${pet.external?tr('需另找'):pet.step ? (pet.sex===null?tr('目标子代'):tr('第 {0} 步子代',pet.step)) : same?tr('阵容第 {0} 只',pet.index!+1):tr('已拥有')}</small></div></div>`
}
const describe=(p:Member)=>[p.external?tr('需另找'):'',pals[p.pal].name,p.sex===null?'':p.sex?'♀':'♂',join(p.traits)].filter(Boolean).join(' ')
function adviceText(steps:Step[], {focus,topic}:Advice) {
  const step = steps[focus-1]
  if(!step) throw Error(tr('模型未选中有效步骤，请重试。'))
  const {father,mother,child} = step
  const required = child.traits
  const extra = [...new Set([...father.traits,...mother.traits].filter(t=>!required.includes(t)))]
  const sources = [father,mother].flatMap(parent=>{
    const useful = parent.traits.filter(t=>required.includes(t))
    return useful.length?[tr('{0} 可提供「{1}」。',pals[parent.pal].name,join(useful))]:[]
  })
  const keep = steps.filter(s=>s.child.sex!==null).map(({child:c})=>
    tr('第 {0} 步保留 {1}。',c.step!,describe(c)))
  const tip = topic==='多余词条' && extra.length
    ? tr('「{0}」不在目标中，无需为了保留它们反复孵蛋。',join(extra))
    : topic==='留种性别' && child.sex!==null
    ? tr('如果孵出的性别不符，继续用同一组亲本配种。')
    : tr('词条不会必然遗传，每次孵化后都要核对。')
  const final = steps.at(-1)!.child
  return [[tr('优先核对第 {0} 步。',focus),...sources,tip].join(' '),
    ...keep,tr('最终检查 {0}。',describe(final))].join('\n')
}
function drawRoute({steps,result,missing,unmatched,suggestions}:Route) {
  const exact=result&&!missing.length&&!unmatched.length
  $('summary').textContent=result?`${tr('{0} 步',steps.length)} · ${exact?tr('目标匹配'):tr('部分匹配')}`:tr('未找到路线')
  let html=''
  if(steps.length){
    const helpers=new Map<string,Member>()
    for(const {father,mother} of steps){
      for(const p of [father,mother])if(p.external)helpers.set(p.pal+'-'+p.sex,p)
    }
    if(helpers.size){
      const names=[...helpers.values()].map(p=>pals[p.pal].name+sex(p.sex)).join(locale==='en'||locale==='ko'?', ':'、')
      html+=`<p class="supply"><b>${tr('需另找 {0} 只',helpers.size)}</b> · ${names}${tr('（无需目标词条）')}</p>`
    }
    const path=steps.map(s=>pals[s.child.pal].name)
    html+=`<p class="hint">${steps.length===1?tr('可以直接配出'):tr('按顺序孵出')} · ${path.join(' → ')}</p>`
  }
  const assumed=steps.some(s=>[s.father,s.mother].some(p=>state.roster[p.index!]?.sex===-1))
  if(assumed||(!result&&state.roster.some(p=>p.sex===-1)))
    html+=`<p class="warning">${tr('有帕鲁未填性别。图中 ♂（公）和 ♀（母）是配种要求，若不符可点阵容中的帕鲁修改后重算。')}</p>`
  if(missing.length) html+=`<p class="warning">${tr('阵容中缺少「{0}」的遗传来源。请补充带这些词条的亲本。',join(missing))}</p>`
  if(!result) {
    html+=`<p class="empty">${tr('用当前阵容在 8 步内未找到路线。请检查亲本性别，或尝试加入其他帕鲁。')}</p>`
    for(const {pet,other} of suggestions) html+=`<p class="hint">${tr('{0} 可与 {1} 配出目标物种',pals[pet.pal].name+sex(pet.sex),pals[other].name+sex(1-pet.sex))}</p>`
  } else if(!steps.length) {
    const name=tr('阵容第 {0} 只',result.index!+1)+' '+pals[result.pal].name
    html+=`<p class="empty">${tr(exact?'{0} 已满足全部条件。':'{0} 已满足部分条件，8 步内未能合并其余目标词条。',name)}</p>`
  } else {
    if(unmatched.length) html+=`<p class="warning">${tr('8 步内未能同时保留「{0}」，以下仅作部分匹配。',join(unmatched))}</p>`
    html+=steps.map(({father,mother,child},i)=>`<div class="step">
      <div class="stepno">${i+1}</div><div class="cross">${member(father)}${icon('plus')}${member(mother)}${icon('arrow')}${member(child)}</div>
      <div class="keep">${child.sex===null?(child.traits.length?tr('目标词条'):''):tr('留种要求')}${child.sex===null?'':sex(child.sex)}${child.traits.map(trait).join('')||tr('不限词条')}</div>
      </div>`).join('')
    html+=`<div class="note"><span>${tr('词条随机遗传，可能需要多次孵化。')}</span><button class="plain" id="advice">${icon('stars')}${tr('AI 解读路线')}</button></div><div id="answer" role="status" hidden></div>`
  }
  $('output').innerHTML=html
  if($('advice')) $('advice').onclick=async()=>{
    const answer=$('answer')
    const button=$('advice')
    answer.hidden=false
    answer.textContent=labels[provider]+' '+tr('正在分析…')
    button.disabled=true
    const text=steps.map((x,i)=>`${i+1}. ${describe(x.father)} + ${describe(x.mother)} → ${describe(x.child)}`).join('\n')
    try{
      answer.textContent=adviceText(steps,await request('advice',text))
    }catch(e){answer.textContent=e instanceof Error?errorText(e.message):tr('操作失败')}
    button.disabled=false
  }
}
async function request(action:string,text:string,service=provider) {
  const res=await fetch('/api/'+action,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({text,provider:service,locale})})
  const data=await res.json()
  if(!res.ok) throw Error(data.error)
  return data
}
function bulk(text='') {
  show(tr('AI 批量录入'),`<label for="source">${tr('写下你拥有的帕鲁、性别和词条')}</label>
    <textarea autofocus id="source" maxlength="600" rows="6" placeholder="${tr('AI 示例')}"></textarea>
    <small>${tr('可以按词条分组，例如「奉献精神：棉悠悠母、梆梆鲶公母各一只」。明确的名单在本地解析，自由描述由 AI 识别。')}</small>
    <p role="status" id="progress"></p><div class="actions"><button class="primary" id="parse">${icon('stars')}${tr('用 {0} 识别',labels[provider])}</button></div>`)
  $('source').value=text
  $('parse').onclick=async()=>{
    const text=$('source').value.trim()
    const status=$('progress')
    if(!text){status.textContent=tr('请输入帕鲁信息');return}
    const btn=$('parse')
    btn.disabled=true
    status.textContent=labels[provider]+' '+tr('正在识别…')
    try{
      const {pets}=await request('parse',text)
      if(!status.isConnected||!popup.open) return
      if(!pets.length) throw Error(tr('未识别出帕鲁，请检查名称。'))
      review({pets,text})
    }catch(e){status.textContent=e instanceof Error?errorText(e.message):tr('操作失败')}
    finally{btn.disabled=false}
  }
}
$('bulk').onclick=()=>bulk($('names').value)
function review(batch:Batch) {
  const {pets,text}=batch
  show(tr('核对 AI 录入'),`<p id="original"></p><small>${tr('共 {0} 只 · 公 {1} · 母 {2} · 待定 {3}。点击每行可修改。',pets.length,...[0,1,-1].map(s=>pets.filter(p=>p.sex===s).length))}</small>
    <div id="review">${pets.map((p,i)=>`<button class="pet" data-row="${i}">${avatar(p.pal)}<span>${pals[p.pal].name}${p.sex<0?' · '+tr('性别待定'):sex(p.sex)}<span class="tags">${p.traits.map(trait).join('')||tr('无词条')}</span></span>${icon('pen')}</button>`).join('')}</div>
    <div class="actions"><button id="redo">${tr('重新输入')}</button><button class="primary" id="accept" ${!pets.length?'disabled':''}>${tr('加入个人阵容（{0}）',pets.length)}</button></div>`)
  $('original').textContent=text
  $('redo').onclick=()=>bulk(text)
  $('review').onclick=e=>{const b=(e.target as Element).closest<HTMLElement>('[data-row]');if(b)edit(structuredClone(pets[Number(b.dataset.row)]),Number(b.dataset.row),batch)}
  $('accept').onclick=()=>{personal();$('names').value='';state.roster.push(...pets);$('search').value='';popup.close();render()}
}
const labels:Record<string,string>={ollama:'Ollama',codex:'Codex',agy:'agy',claude:'Claude Code'}
const preference='palnest-provider'
const saved=localStorage.getItem(preference)
let provider=saved&&Object.hasOwn(labels,saved)?saved:'ollama'
let availability:Record<string,boolean>={}
function badge() {
  $('model').innerHTML=`<span class="dot"></span>${labels[provider]}${icon('down')}`
  $('model').classList.toggle('online',!!availability[provider])
  $('model').title=tr('切换 AI 服务')
  $('model').setAttribute('aria-label',tr('AI 服务设置，当前使用')+' '+labels[provider])
}
async function refreshProviders() {
  const data=await fetch('/api/status').then(r=>r.json()).catch(()=>({}))
  availability=data.installed||{}
  badge()
  return data
}
$('model').onclick=async()=>{
  show(tr('选择 AI 服务'),`<p>${tr('批量录入和路线解读将使用所选服务。配种计算始终在浏览器中完成。')}</p>
    <fieldset class="providers"><legend>${tr('选择运行方式')}</legend>${Object.entries(labels).map(([id,name])=>
      `<label><input type="radio" name="provider" value="${id}" ${id===provider?'checked':''}>${name}${id==='agy'?' · Antigravity':''}<small id="available-${id}">${tr('检测中…')}</small></label>`
    ).join('')}</fieldset>
    <p id="privacy"></p><p id="check-result" role="status"></p>
    <div class="actions"><button id="probe">${tr('测试连接')}</button><button id="use" class="primary">${tr('保存选择')}</button></div>`)
  const choice=()=>panel.querySelector<HTMLInputElement>('[name=provider]:checked')!.value
  const result=$('check-result')
  const probe=$('probe')
  function hint(){
    $('privacy').textContent=choice()==='ollama'?tr('使用本机 Ollama 模型。测试会用一条示例路线。'):
      tr('CLI 在本机启动，可能把你输入的文本或当前配种路线发给云端，并消耗账号额度。测试只发送示例路线。')
    result.textContent=''
  }
  hint()
  panel.querySelector<HTMLElement>('.providers')!.onchange=hint
  probe.onclick=async()=>{
    const selected=choice()
    probe.disabled=true
    result.textContent=tr('正在测试')+' '+labels[selected]+'…'
    try{
      await request('advice','第1步：天羽龙公（传说） + 百合女王母（认真） → 金驰兽（传说、认真）',selected)
      if(result.isConnected&&choice()===selected)result.textContent=labels[selected]+' '+tr('测试通过，可正常返回结构化结果。')
    }catch(e){
      if(result.isConnected&&choice()===selected)result.textContent=e instanceof Error?errorText(e.message):tr('操作失败')
    }finally{probe.disabled=false}
  }
  $('use').onclick=()=>{
    provider=choice()
    localStorage.setItem(preference,provider)
    badge()
    popup.close()
  }
  const data=await refreshProviders()
  if(!result.isConnected)return
  for(const id of Object.keys(labels)){
    $('available-'+id).textContent=!data.installed?tr('检测失败'):id==='ollama'?
      (data.online?data.model:tr('未连接')):availability[id]?tr('已安装'):tr('未找到')
  }
}
badge()
refreshProviders()
render()

$('savefile').onclick=()=>{
  show(tr('从游戏存档导入'),`
    <p>${tr('选择')} <b>Level.sav</b>${tr('。如需次元帕鲁箱，可同时选择同一世界的')} <b>${tr('玩家ID_dps.sav')}</b></p>
    <details class="locations"><summary>${tr('Windows / Linux 存档在哪里？')}</summary>
      <p>${tr('Windows 单机（Steam）')}<code>%LOCALAPPDATA%\\Pal\\Saved\\SaveGames\\SteamID\\${tr('世界ID')}\\</code></p>
      <p>${tr('Windows / Linux 专用服务器')}<code>Pal/Saved/SaveGames/0/${tr('世界ID')}/</code></p>
      <p>${tr('次元箱位于世界目录的 Players 文件夹。远程服务器请先取同一时间的备份副本，或通过挂载目录选择文件。')}</p>
    </details>
    <label for="files">${tr('选择存档文件（可多选）')}</label>
    <input id="files" type="file" multiple accept=".sav">
    <label class="pick-world">${tr('或选择整个世界目录')}<input type="file" id="world" webkitdirectory multiple></label>
    <small>${tr('在浏览器中只读解析，不上传存档，也不调用 AI。')}</small>
    <p id="save-status" role="status"></p>
    <div id="players" hidden>
      <label for="player">${tr('选择自己的角色')}</label><select id="player"></select>
      <div id="details"></div>
    </div>`)
  const status=$('save-status'), player=$('player'), details=$('details')
  let task:Worker,timer:ReturnType<typeof setTimeout>
  function stop(){task?.terminate();clearTimeout(timer)}
  popup.addEventListener('close',stop,{once:true})
  $('world').onchange=$('files').onchange=e=>{
    stop()
    const input=e.target as HTMLInputElement
    const directory=input.id==='world'
    const files=Array.from(input.files??[]).filter(file=>!directory ||
      /^[^/]+\/(Level\.sav|Players\/[0-9a-f]{32}_dps\.sav)$/i.test(file.webkitRelativePath))
    input.value=''
    $('players').hidden=true
    details.replaceChildren()
    player.replaceChildren()
    if(!files.length){status.textContent=tr('请选直接包含 Level.sav 的世界目录。');return}
    status.textContent=tr('正在读取存档…')
    task=new Worker('/save-worker.js',{type:'module'})
    timer=setTimeout(()=>{stop();status.textContent=tr('读取超时，请分开选择存档。')},120000)
    task.onerror=()=>{stop();status.textContent=tr('无法启动存档解析，请检查浏览器版本。')}
    task.onmessage=({data})=>{
      if(data.index){status.textContent=tr('正在解析第 {0} / {1} 个文件…',data.index,files.length);return}
      stop()
      if(data.error){status.textContent=errorText(data.error,'存档解压或解析失败，请检查文件完整性和游戏版本。');return}
      const groups:Player[]=data.groups
      if(!groups.length){status.textContent=tr('未找到有明确归属的帕鲁或玩家。');return}
      status.textContent=tr('共找到 {0} 个角色。请核对名字和玩家 ID。',groups.length)
      $('players').hidden=false
      player.add(new Option(tr('请选择角色…'),''))
      groups.forEach((g,i)=>player.add(new Option(`${g.name||tr('未命名角色')} · ${g.uid.slice(0,8)}…${g.uid.slice(-6)} · ${g.pets.length}`,String(i))))
      player.onchange=()=>{
        details.replaceChildren()
        if(!player.value)return
        const g=groups[+player.value]
        const info=document.createElement('small')
        info.textContent=`ID ${g.uid} · ${tr('已识别 {0} 只，跳过 {1} 个未收录角色、{2} 条未知或超限词条。',g.pets.length,g.skipped,g.unknown)}`
        details.append(info)
        if(!g.pets.length)return
        const preview=document.createElement('div')
        preview.className='save-preview'
        preview.innerHTML=g.pets.map(p=>`<div>${avatar(p.pal)}<span>${pals[p.pal].name} ${sex(p.sex)}<span class="tags">${p.traits.map(trait).join('')||tr('无已识别词条')}</span></span></div>`).join('')
        details.append(preview)
        const actions=document.createElement('div')
        actions.className='actions'
        actions.innerHTML=`${own.roster.length?`<button id="replace">${tr('替换个人阵容')}</button>`:''}<button id="append" class="primary">${tr('追加 {0} 只',g.pets.length)}</button>`
        details.append(actions)
        function apply(replace:boolean){
          if(replace&&!confirm(tr('将替换个人阵容中的 {0} 只帕鲁。确认继续？',own.roster.length)))return
          const previous=own.roster
          const next=replace?g.pets:previous.concat(g.pets)
          try{localStorage.setItem(storageKey,encodeRoster({...own,roster:next},dex))}
          catch{status.textContent=tr('浏览器存储空间不足，未导入。');return}
          personal()
          own.roster=next
          $('search').value=''
          popup.close()
          render()
          $('feedback').className=''
          $('feedback').innerHTML=`${tr('已导入 {0} 只帕鲁',g.pets.length)}<button type="button">${tr('撤销')}</button>`
          $('feedback').querySelector('button')!.onclick=()=>{own.roster=previous;render()}
        }
        $('append').onclick=()=>apply(false)
        if($('replace'))$('replace').onclick=()=>apply(true)
      }
      if(groups.length===1){player.value='0';player.dispatchEvent(new Event('change'))}
    }
    task.postMessage({files,dex:{pals,skills}})
  }
}
