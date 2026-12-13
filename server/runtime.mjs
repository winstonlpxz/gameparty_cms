import {OperationError} from './operations.mjs'
import {readFileSync,writeFileSync,renameSync,existsSync} from 'node:fs'
import {randomUUID} from 'node:crypto'
const gen='image-generate',audit='image-review'
function requireValue(ok,msg){if(!ok)throw new OperationError(msg)}
export function runtime(dir,legacy,get){
 const old=legacy.info(),file=dir+'/connections.json'
 let links
 function save(rows){
  writeFileSync(file+'.tmp',JSON.stringify(rows),{mode:0o600})
  renameSync(file+'.tmp',file);links=rows
 }
 if(existsSync(file))links=JSON.parse(readFileSync(file))
 else{
  const path=dir+'/provider-secret.json',keys=existsSync(path)?JSON.parse(readFileSync(path)):{}
  save([{id:'chat',name:'火山引擎',url:old.baseUrl,image:false,key:keys.apiKey||process.env.AI_API_KEY||'',models:[...new Set([...old.models,old.textModel,old.reviewModel])].map(id=>({id,vision:/flash|kimi/.test(id),enabled:true}))},
   {id:'images',name:'即梦',url:old.imageBaseUrl||'https://ark.cn-beijing.volces.com/api/v3',image:true,key:keys.imageApiKey||'',models:[{id:old.imageModel||'doubao-seedream-5-5-261028',enabled:true}]}])
 }
 function clean(id,v){
  const defaults={connection:id===gen?'images':'chat',model:({'text-fill':old.textModel,'text-review':old.reviewModel,[gen]:old.imageModel})[id]||'',temperature:old.temperature,maxTokens:old.maxTokens,topP:1,timeout:180,json:false,edge:1024,refEdge:768,refs:true,autoAudit:false,size:'2K',background:'auto',watermark:false,response_format:'url',...old.seedream,extra:'{}'}
  const s=Object.fromEntries(Object.entries(defaults).map(([k,d])=>[k,v?.[k]??d]))
  for(const k in defaults)requireValue(typeof s[k]===typeof defaults[k],'参数类型错误 '+k)
  requireValue(s.model.length<=150&&s.connection.length<=64&&s.temperature>=0&&s.temperature<=2&&s.topP>0&&s.topP<=1&&Number.isInteger(s.maxTokens)&&s.maxTokens>=256&&s.maxTokens<=32768&&Number.isInteger(s.timeout)&&s.timeout>=10&&s.timeout<=300,'请检查模型参数范围')
  requireValue([512,768,1024,1536,2048].includes(s.edge)&&[512,768,1024].includes(s.refEdge),'请检查审核图片尺寸')
  const [w,h]=s.size.split('x').map(Number)
  requireValue((['1K','1.5K','2K'].includes(s.size)||(/^[1-9]\d{2,4}x[1-9]\d{2,4}$/.test(s.size)&&w*h>=921600&&w*h<=8294400&&w<=16*h&&h<=16*w))&&['auto','transparent','opaque'].includes(s.background)&&['url','b64_json'].includes(s.response_format),'图片尺寸或格式无效')
  let x
  try{x=JSON.parse(s.extra||'{}')}catch{throw new OperationError('扩展参数需要有效 JSON')}
  requireValue(x&&typeof x==='object'&&!Array.isArray(x)&&Object.entries(x).every(([k,n])=>(id===gen?['seed']:['frequency_penalty','presence_penalty','seed']).includes(k)&&Number.isFinite(n)),'扩展参数仅允许 seed，聊天模型还可填 frequency_penalty、presence_penalty')
  return s
 }
 function resolve(id,s){
  const c=links.find(c=>c.id===s?.connection)
  const m=c?.models.find(m=>m.enabled&&m.id===s.model)
  requireValue(c?.key&&m&&(id===audit?m.vision&&!/seedream/i.test(m.id):id===gen?c.image&&!m.vision:!c.image),id===audit?'请在图片审核规则中选择可用的视觉模型':'请检查规则绑定的模型和 API Key')
  return c
 }
 function settings(){
  const rules=get().rules,steps=Object.fromEntries(rules.map(r=>[r.id,clean(r.id,r.runtime)]))
  const a=steps['text-fill'],b=steps[gen]
  const url=s=>links.find(c=>c.id===s.connection)?.url
  return {steps,baseUrl:url(a),textModel:a.model,reviewModel:steps['text-review'].model,imageModel:b.model,imageBaseUrl:url(b),temperature:a.temperature,maxTokens:a.maxTokens,seedream:{size:b.size,response_format:b.response_format,background:b.background,watermark:b.watermark,stream:false,output_format:'png'}}
 }
 function preflight(ids){
  for(const id of ids){
   const r=get().rules.find(r=>r.id===id)
   requireValue(r?.enabled,'请先启用'+(r?.title||id))
   resolve(id,r.runtime)
  }
 }
 function info(){
  const p=settings(),ready=id=>{try{preflight([id]);return true}catch{return false}}
  return {...p,hasApiKey:ready('text-fill'),hasImageApiKey:ready(gen),canAudit:ready(audit),autoAudit:ready(audit)&&p.steps[gen].autoAudit,models:links.find(c=>c.id===p.steps['text-fill'].connection)?.models.filter(m=>m.enabled).map(m=>m.id)||[]}
 }
 function list(){return links.map(({key,...c})=>({...c,hasKey:!!key}))}
 async function run(args){
  const id=args.step,p=args.provider||settings(),s=p.steps[id],c=resolve(id,s)
  if(id===gen)requireValue(c.url===p.imageBaseUrl,'连接已变更，请重新提交任务')
  return legacy.run({...args,provider:{...p,...s,baseUrl:c.url,reviewModel:s.model,textModel:s.model},probeKey:c.key,cast:id===audit&&!s.refs?null:args.cast,signal:AbortSignal.any([AbortSignal.timeout(s.timeout*1000),...(args.signal?[args.signal]:[])])})
 }
 return {settings,info,preflight,clean,list,run,
  save(b){
   const prev=links.find(c=>c.id===b.id)
   let u;try{u=new URL(b.url)}catch{throw new OperationError('接口地址无效')}
   requireValue(u.protocol==='https:'&&!u.username&&!u.password&&!u.search&&!u.hash&&!u.port&&/(^|\.)(volces\.com|volceapi\.com)$/.test(u.hostname),'需要火山引擎 HTTPS 地址')
   const url=u.href.replace(/\/$/,'').replace(/\/(images\/generations|chat\/completions)$/,'')
   const key=b.key?.trim()||(prev?.url===url&&prev.key)
   requireValue(key&&key.length<=4096&&b.name?.trim()&&Array.isArray(b.models)&&b.models.length>0&&new Set(b.models.map(m=>m.id)).size===b.models.length,'请检查名称、密钥和模型列表。地址变更需重新填写密钥')
   const models=b.models.map(m=>{requireValue(/^[\w./:-]{1,150}$/.test(m.id),'模型 ID 无效');requireValue(!m.vision||!/seedream/i.test(m.id),'Seedream 用于生图，请另加视觉理解模型');return {id:m.id,enabled:!!m.enabled,vision:!!m.vision}})
   const c={id:prev?.id||randomUUID(),name:b.name.trim(),url,key,image:!!b.image,models}
   save(prev?links.map(x=>x===prev?c:x):[...links,c]);return list()
  },
  check({connection,model}){
   const c=links.find(x=>x.id===connection)
   requireValue(c?.key&&c.models.some(m=>m.id===model&&m.enabled),'请先保存并启用模型')
   return legacy.check(c.image&&!c.models.find(m=>m.id===model).vision?{target:'image',imageModel:model,imageBaseUrl:c.url,imageApiKey:c.key,seedream:settings().seedream}:{target:'text',textModel:model,baseUrl:c.url,apiKey:c.key})
  },
  plan(p,model,input,rule,signal){const s=p.steps['text-fill'],c=resolve('text-fill',s);return legacy.plan({...p,...s,baseUrl:c.url},model,input,rule,AbortSignal.any([signal,AbortSignal.timeout(s.timeout*1000)]),c.key)},
  identify(sheet){const s=settings().steps[audit],c=resolve(audit,s);return legacy.identify(sheet,c.url,s.model,c.key)}
 }
}
