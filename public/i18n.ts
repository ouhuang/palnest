import {detectLanguage,languages} from './locale.ts'
import {messages} from './messages.ts'

const saved=localStorage.getItem('palnest-language')
export let locale=detectLanguage(saved?[saved]:navigator.languages)
export function t(key:string,...args:(string|number)[]){
  const index=Object.keys(languages).indexOf(locale)
  const message=messages[key]?.[index]??key
  return message.replace(/\{(\d+)\}/g,(_,n)=>String(args[+n]))
}
export function errorText(message:string,fallback='操作失败'){
  if(locale==='zh-Hans'||messages[message])return t(message)
  if(message.includes('的词条超过 4 个'))return t('每只帕鲁最多 4 个词条。')
  for(const key of Object.keys(messages)){
    if(!key.includes('{0}')||key.includes('{1}'))continue
    const [prefix,suffix]=key.split('{0}')
    if(prefix.length+suffix.length<8||!message.startsWith(prefix)||!message.endsWith(suffix))continue
    return t(key,message.slice(prefix.length,message.length-suffix.length))
  }
  return /[\u4e00-\u9fff]/.test(message)?t(fallback):message
}

// Capture only the original page labels, never user-entered text or generated cards.
export function initLanguage(refresh:()=>void){
  const select=document.querySelector<HTMLSelectElement>('#language')!
  const labels:(()=>void)[]=[]
  const walker=document.createTreeWalker(document.body,NodeFilter.SHOW_TEXT)
  while(walker.nextNode()){
    const node=walker.currentNode
    const raw=node.textContent!
    const key=raw.trim()
    if(messages[key])labels.push(()=>node.textContent=raw.replace(key,t(key)))
  }
  for(const el of document.querySelectorAll('[placeholder],[aria-label]')){
    for(const attr of ['placeholder','aria-label']){
      const key=el.getAttribute(attr)
      if(key&&messages[key])labels.push(()=>el.setAttribute(attr,t(key)))
    }
  }
  for(const [value,label] of Object.entries(languages))select.add(new Option(label,value))
  function apply(){
    select.value=locale
    document.documentElement.lang=locale
    document.title=t('帕鲁育种室')+' · '+t('配种规划')
    labels.forEach(update=>update())
    document.querySelector<HTMLTextAreaElement>('#names')!.placeholder=t('名单示例')
  }
  select.onchange=()=>{
    locale=detectLanguage([select.value])
    localStorage.setItem('palnest-language',locale)
    apply()
    refresh()
  }
  apply()
}
