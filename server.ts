import {detectLanguage} from './public/locale.ts'
import {canonicalNames,normalizeRoster,parseList} from './public/roster.ts'
import {projectPrompt} from './project-skills.ts'
import type {Dex} from './public/types.ts'
import type {ServerResponse} from 'node:http'
import { AIError, generate, providers, status } from './ai.ts'
import http from 'node:http'
import { readFile } from 'node:fs/promises'
import { extname } from 'node:path'

const port = Number(process.env.PORT || 4173)
const host = '127.0.0.1'
let active = 0
const {pals, skills}:Dex = JSON.parse(await readFile(new URL('./public/data/dex.json',import.meta.url),'utf8'))
const types:Record<string,string> = {'.html':'text/html', '.css':'text/css', '.js':'text/javascript', '.png':'image/png', '.json':'application/json', '.svg':'image/svg+xml'}
const json = (res:ServerResponse,status:number,data:unknown) => {
  res.writeHead(status, {'content-type':'application/json; charset=utf-8','cache-control':'no-store'})
  res.end(JSON.stringify(data))
}

async function parseRoster(text:string,provider:string,signal:AbortSignal,language:string) {
  text=normalizeRoster(text)
  // Unambiguous lists need no model call. Free-form notes still use pal-roster.
  try {
    return parseList(text,{pals,skills},language)
  } catch {
    // The model can interpret narrative phrasing that the list parser rejects.
  }
  const original=text
  text=canonicalNames(text,{pals,skills},language)
  const names = pals.map(p=>p.name).filter(n=>text.includes(n))
  const traits = skills.map(s=>s.name).filter(n=>text.includes(n))
  if (!names.length) return []
  const schema = {type:'object',additionalProperties:false,properties:{pets:{type:'array',items:{
    type:'object',additionalProperties:false,properties:{name:{type:'string',enum:names},sex:{type:'string',enum:['公','母','未知']},
      traits:{type:'array',items:{type:'string',enum:traits.length?traits:['无']}}},
    required:['name','sex','traits']
  }}},required:['pets']}
  const answer = await generate<{pets:{name:string;sex:string;traits:string[]}[]}>(provider,await projectPrompt('parse',{language,names,traits,text,original}),schema,signal)
  if(answer.pets.length>20)throw new AIError('本次识别超过 20 只，请分批输入或使用词条分组格式。')
  return answer.pets.filter(p=>names.includes(p.name)).map(p=>({
    pal:pals.findIndex(x=>x.name===p.name), sex:['公','母'].indexOf(p.sex),
    traits:[...new Set(p.traits.filter(t=>traits.includes(t)))].slice(0,4)
  }))
}

http.createServer(async (req,res)=>{
  if (req.headers.host !== host+':'+port || (req.headers.origin && req.headers.origin !== 'http://'+req.headers.host))
    return json(res,403,{error:'仅允许本机访问'})
  const path = new URL(req.url??'/','http://'+host).pathname
  res.setHeader('Content-Security-Policy',"default-src 'self'; script-src 'self' 'wasm-unsafe-eval'; style-src 'self' 'unsafe-inline'; frame-ancestors 'none'; base-uri 'none'")
  res.setHeader('X-Content-Type-Options','nosniff')
  try {
    if (path==='/api/status') return json(res,200,await status())
    if (req.method==='POST' && ['/api/parse','/api/advice','/api/recommend'].includes(path) && req.headers['content-type']==='application/json') {
      let body = ''
      req.setEncoding('utf8')
      for await (const chunk of req) {
        body+=chunk
        if(body.length>5000) return json(res,413,{error:'请分批输入'})
      }
      const {text,provider='ollama',locale}:{locale?:string;text?:string;provider?:string} = JSON.parse(body) || {}
      const language=detectLanguage(typeof locale==='string'?[locale]:[])
      if(typeof provider!=='string'||!Object.hasOwn(providers,provider)) return json(res,400,{error:'无效的 AI 服务'})
      if(typeof text!=='string' || !text.trim()) return json(res,400,{error:'请输入内容'})
      if(active>=2) return json(res,429,{error:'已有两项 AI 任务正在运行，请稍后重试。'})
      const controller=new AbortController()
      const {signal}=controller
      res.on('close',()=>controller.abort())
      active++
      try {
        if(path==='/api/parse') return json(res,200,{pets:await parseRoster(text,provider,signal,language)})
        if(path==='/api/recommend'){
          const {goal,target,traits}=JSON.parse(text)??{}
          const pal=pals.find(p=>p.name===target)
          if(!pal||!['战斗','打工','坐骑'].includes(goal)||!Array.isArray(traits))
            return json(res,400,{error:'请指定目标、用途和候选词条。'})
          const candidates=skills.filter(s=>traits.includes(s.name)).map(({name,desc})=>({name,desc}))
          if(!candidates.length)return json(res,200,{traits:[]})
          const schema={type:'object',additionalProperties:false,required:['traits'],properties:{
            traits:{type:'array',items:{type:'string',enum:candidates.map(t=>t.name)}}
          }}
          const prompt=await projectPrompt('recommend',{language,goal,target:pal.name,candidates})
          const answer=await generate<{traits:string[]}>(provider,prompt,schema,signal)
          return json(res,200,{traits:[...new Set(answer.traits)].slice(0,4)})
        }
        // The model selects priorities only. All displayed facts come from the solver.
        const steps = text.split('\n')
        if(steps.length>8) return json(res,400,{error:'路线最多 8 步'})
        const schema = {type:'object',additionalProperties:false,properties:{
          focus:{type:'integer',enum:steps.map((_,i)=>i+1)},
          topic:{type:'string',enum:['词条来源','留种性别','多余词条']}
        },required:['focus','topic']}
        const decision = await generate(provider,await projectPrompt('advice',{language,steps}),schema,signal)
        return json(res,200,decision)
      } finally { active-- }
    }
    if(req.method!=='GET' || !/^\/[a-zA-Z0-9._/-]*$/.test(path) || path.includes('..')) return json(res,404,{})
    const file = path==='/'?'/index.html':path
    if(file.endsWith('.ts'))return json(res,404,{})
    const asset=['/ooz/index.js','/ooz/build/ooz.js'].includes(file) ? './node_modules/ooz-wasm/'+file.slice(5) : (file.endsWith('.js')?'./dist':'./public')+file
    const content = await readFile(new URL(asset,import.meta.url))
    res.writeHead(200,{'content-type':types[extname(file)]||'application/octet-stream'})
    res.end(content)
  } catch (err) {
    if(!path.startsWith('/api/')) return json(res,404,{error:'文件不存在'})
    if(err instanceof SyntaxError) return json(res,400,{error:'请求格式无效'})
    json(res,503,{error:err instanceof AIError ? err.message : 'AI 服务暂时不可用，请重试。'})
  }
}).listen(port,host,()=>console.log('http://'+host+':'+port))
