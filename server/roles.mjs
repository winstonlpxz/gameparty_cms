import {readFileSync,writeFileSync,renameSync,existsSync} from 'node:fs'
import path from 'node:path'
import {OperationError} from './operations.mjs'

const invalid=message=>{throw new OperationError(message)}
export function createRoles(dir){
 const file=path.join(dir,'roles.json')
 let state=existsSync(file)?JSON.parse(readFileSync(file,'utf8')):{revision:0,roles:[],style:'手绘绘本，柔和蜡笔质感，温暖简洁背景，无文字',reference:''}
 function media(url){
  if(typeof url!=='string'||!/^\/api\/media\/[a-f0-9-]+\.png$/.test(url)||!existsSync(path.join(dir,'media',path.basename(url))))invalid('请选择有效的本站角色图片。')
  return url
 }
 function save(input){
  if(input.revision!==state.revision)throw new OperationError('主角团已更新，请刷新后再试。',409)
  if(!Array.isArray(input.roles)||input.roles.length>100)invalid('角色列表无效。')
  function text(v,max=500){
   if(typeof v!=='string'||v.length>max)invalid('请检查角色字段与长度。')
   return v.trim()
  }
  const ids=new Set(),names=new Set()
  const roles=input.roles.map(r=>{
   const id=text(r.id,60),name=text(r.name,32)
   if(!/^[a-zA-Z0-9_-]+$/.test(id)||!name||ids.has(id)||names.has(name)||typeof r.enabled!=='boolean')invalid('角色 ID 或名称不正确或重复。')
   ids.add(id);names.add(name)
   const role={id,name,enabled:r.enabled,sheet:media(r.sheet),front:r.front?media(r.front):'',extra:r.extra?media(r.extra):''}
   for(const k of ['species','appearance','locks','avoid','personality','tags'])role[k]=text(r[k])
   if(!role.species||!role.locks)invalid('请填写物种和固定特征。')
   if(!Array.isArray(r.colors)||r.colors.length!==3||!r.colors.every(c=>/^#[0-9a-f]{6}$/i.test(c)))invalid('请检查角色配色。')
   return {...role,colors:r.colors}
  })
  const next={roles,revision:state.revision+1,style:text(input.style,1500),reference:input.reference?media(input.reference):''}
  if(!next.style)invalid('请填写画面风格。')
  writeFileSync(file+'.tmp',JSON.stringify(next),{mode:0o600});renameSync(file+'.tmp',file);state=next
  return next
 }
 function choose(game,{mode='auto',ids=[],lead='',style=''}={}){
  const pool=state.roles.filter(r=>r.enabled)
  if(!pool.length)invalid('请先配置并启用主角团。')
  if(!['auto','all','manual'].includes(mode)||!Array.isArray(ids))invalid('出场模式无效。')
  let roles=pool
  if(mode==='manual'){
   roles=pool.filter(r=>ids.includes(r.id))
   if(!roles.length||roles.length!==ids.length)invalid('请选择已启用的出场角色。')
  }else if(mode==='auto'){
   const info=[game.name,game.type,...game.rules,...game.tags,game.cardDescription].join(' ')
   const score=r=>r.tags.split(/[、，,\s]+/).filter(k=>k&&info.includes(k)).length*3+(r.personality.match(/[一-龥]{2}/g)||[]).filter(k=>info.includes(k)).length
   const count=Math.max(2,Math.min(game.playerMax||5,game.playerMin||({'2':2,'3-4':3,'5+':5})[game.players]))
   roles=pool.sort((a,b)=>score(b)-score(a)).slice(0,count)
  }
  if(lead&&!roles.some(r=>r.id===lead))invalid('主角必须在出场名单内。')
  if(lead)roles.sort((a,b)=>Number(b.id===lead)-Number(a.id===lead))
  const refs=roles.map(r=>({name:r.name,url:r.sheet}))
  if(state.reference&&!style)refs.push({name:'画风参考，仅参考笔触和质感',url:state.reference})
  for(const r of roles)for(const url of [r.front,r.extra])if(url)refs.push({name:r.name+'补充',url})
  if(refs.length>10)invalid('参考图超过 10 张，请减少角色或补充素材。')
  refs.forEach(r=>media(r.url))
  const art=textStyle(style)||state.style
  const description=['画面风格：'+art,'只画以下成员，每人一次。'+(lead?'主角为'+roles[0].name+'。':''),'参考顺序：'+refs.map((r,i)=>'图'+(i+1)+' '+r.name).join('，'),'忽略参考图中的文字、布局和重复视角。',...roles.map(r=>[r.name,r.species,r.colors.join(' '),r.appearance,'必须保留 '+r.locks,'禁止 '+r.avoid,r.personality].join(' · '))].join('\n')
  return structuredClone({revision:state.revision,roles,mode,lead,style:art,refs,description})
 }
 function textStyle(s){if(typeof s!=='string'||s.length>1500)invalid('画风描述过长。');return s.trim()}
 return {save,choose,media,get:()=>structuredClone(state)}
}
