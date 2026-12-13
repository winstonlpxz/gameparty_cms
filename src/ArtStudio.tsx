import {canRecover} from "./operations-types"
import {Progress} from './Progress'
import ZoomImage from './components/ZoomImage'
import {useEffect,useState} from 'react'
import {api} from './api'
import type {GameRecord,OperationsData,TaskRecord} from './operations-types'
import {Portrait,type Cast} from './Roles'
import {ImagePreview} from './components/ImageUpload'
import Select from './components/SelectControl'
import './Phase.css'
type Props={data:OperationsData;csrf:string;load:()=>Promise<OperationsData>;initial:string}
type Target='homepageImage'|'detailImage'
const targets={homepageImage:'首页图',detailImage:'详情图'}
const src=(t:TaskRecord)=>t.steps.some(s=>s.id==='image-generate'&&s.status==='succeeded')?t.candidate[t.image?.target||'homepageImage']:undefined
const status:Record<string,string>={cancelled:'已取消',queued:'排队中',running:'生成中',failed:'未通过',succeeded:'完成'}
type Plan={cast:Cast;prompt:string;revision:number}
export default function ArtStudio({data,csrf,load,initial}:Props){
 const [id,choose]=useState(initial||data.games[0]?.id),[target,setTarget]=useState<Target>('homepageImage')
 const [mode,setMode]=useState('auto'),[ids,mark]=useState<string[]>([]),[style,paint]=useState(''),[extra,write]=useState(''),[size,resize]=useState(''),[count,amount]=useState(1),[audit,check]=useState(!!data.provider.autoAudit)
 const [plan,setPlan]=useState<Plan>(),[err,fail]=useState(''),[busy,lock]=useState(false),[scope,filter]=useState('game'),[pair,compare]=useState<string[]>([])
 const [draftReady,ready]=useState(false)
 const g=data.games.find(x=>x.id===id),p=data.provider
 const draftName='art-draft:'+id+':'+target
 useEffect(()=>{
  let tmp:{extra?:string;style?:string}={}
  try{tmp=JSON.parse(sessionStorage.getItem(draftName)||'{}')}catch{/* drafts are optional */}
  const timer=setTimeout(()=>{if(!draftReady){write(tmp.extra||'');paint(tmp.style||'');ready(true)}},0)
  return()=>clearTimeout(timer)
 },[draftName,draftReady])
 useEffect(()=>{
  if(draftReady)try{sessionStorage.setItem(draftName,JSON.stringify({extra,style}))}catch{/* keep form usable */}
 },[draftReady,draftName,extra,style])
 const roster=data.roster.roles.filter(r=>r.enabled)
 const history=data.tasks.filter(t=>t.steps.some(s=>s.id==='image-generate'))
 const rows=history.filter(t=>scope==='all'||(scope==='stars'?t.favorite:(t.gameId===id&&(t.image?.target||'homepageImage')===target)))
 const selection={mode,ids,style,lead:mode==='manual'?ids[0]||'':''}
 const payload=JSON.stringify({gameId:id,revision:g?.revision,content:g?.content,target,extra,selection,audit})
 const [loaded,stamp]=useState('')
 useEffect(()=>{
  let live=true
  const timer=setTimeout(()=>{
   if(!id)return
   api<Plan>('/api/images/plan','POST',JSON.parse(payload),csrf).then(r=>{if(live){setPlan(r);stamp(payload);fail('')}}).catch(e=>{if(live){setPlan(undefined);fail(e.message)}})
  },250)
  return()=>{live=false;clearTimeout(timer)}
 },[id,payload,csrf,data.roster.revision])
 const chosen=mode==='manual'?ids:plan?.cast?.roles.map(r=>r.id)||[]
 function reset(next:string){ready(false);choose(next);setMode('auto');mark([]);filter('game');compare([])}
 async function act(fn:()=>Promise<string>){
  lock(true);fail('')
  try{const text=await fn();window.dispatchEvent(new CustomEvent('gp-toast',{detail:text}));await load()}catch(e){fail((e as Error).message)}finally{lock(false)}
 }
 function generate(){
  if(!draftReady||!plan||!g||loaded!==payload||!confirm('将为「'+g.content.name+'」生成 '+count+' 张'+targets[target]+(audit?'，每张单独审核':'')+'。按模型服务商计费，继续吗？'))return
  void act(async()=>{
   await api('/api/tasks/batch','POST',{kind:'image-generate',items:[{gameId:id,revision:g.revision}],target,count,selection,audit,extra,size,configRevision:plan.revision,castRevision:plan.cast.revision,prompt:plan.prompt},csrf)
   filter('game');compare([]);return '已加入生成队列'
  })
 }
 function reuse(t:TaskRecord){
  reset(t.gameId);ready(true);setTarget(t.image?.target||'homepageImage')
  mark(t.cast?.roles.map(r=>r.id).filter(x=>roster.some(r=>r.id===x))||[]);setMode(t.cast?'manual':'auto')
  paint(t.cast?.style===data.roster.style?'':t.cast?.style||'');write(t.image?.extra||'');check(!!data.provider.canAudit&&!!t.image?.audit)
  const s=t.provider.seedream?.size||''
  resize(['1K','1.5K','2K','1872x2080'].includes(s)?s:'')
  window.scrollTo(0,0)
 }
 function adopt(t:TaskRecord,record:GameRecord){
  const field=t.image?.target||'homepageImage'
  if(!confirm((canRecover(t)?'审核未完成。':'')+'将这张图用于「'+record.content.name+'」的'+targets[field]+'并保存为草稿？'))return
  void act(async()=>{await api('/api/games/'+record.id,'PUT',{revision:record.revision,content:{...record.content,[field]:src(t)}},csrf);return '已保存草稿'})
 }
 const comparing=history.filter(t=>pair.includes(t.id))
 return <div className="art-space">
 <section className="phase-box art-controls">
 <h2>创作设置</h2>
 <label className="field">关联游戏<Select label="关联游戏" value={id||''} onValueChange={reset} options={data.games.map(r=>({value:r.id,label:r.content.name}))}/></label>
 <div className="segments">{(['homepageImage','detailImage'] as const).map(v=><button key={v} aria-pressed={target===v} onClick={()=>{ready(false);setTarget(v);filter('game');compare([])}}>{targets[v]}</button>)}</div>
 <label className="field">出场角色<Select label="出场角色" value={mode} onValueChange={v=>{mark(chosen);setMode(v)}} options={[{value:'auto',label:'智能选择'},{value:'all',label:'全员出场'},{value:'manual',label:'手动选择 · 首位为主角'}]}/></label>
 <div className="cast-options">{roster.map(r=><button key={r.id} aria-pressed={chosen.includes(r.id)} onClick={()=>{mark(chosen.includes(r.id)?chosen.filter(x=>x!==r.id):[...chosen,r.id]);setMode('manual')}}><Portrait r={r}/>{selection.lead===r.id?'★':''}{r.name}</button>)}</div>
 <label className="field">画风<textarea rows={2} maxLength={1500} placeholder={data.roster.style} value={style} onChange={e=>paint(e.target.value)}/></label>
 {p.seedream&&<label className="field">图片尺寸<Select label="图片尺寸" value={size} onValueChange={resize} options={['','1K','1.5K','2K','1872x2080'].map(v=>({value:v,label:v||'默认 · '+p.seedream?.size}))}/></label>}
 <label className="field">补充要求<textarea rows={3} maxLength={1000} value={extra} onChange={e=>write(e.target.value)} placeholder="动作、道具、场景…"/></label>
 <div className="segments">{[1,2,4].map(n=><button key={n} aria-pressed={count===n} onClick={()=>amount(n)}>{n} 张</button>)}</div>
 <label><input type="checkbox" disabled={!data.provider.canAudit} checked={audit} onChange={e=>check(e.target.checked)}/> 逐张审核{!data.provider.canAudit&&" · 请先配置视觉审核模型"}</label>
 {plan?.cast&&loaded===payload&&<details><summary>提示词 · {plan.cast.refs.length} 张参考图</summary><div className="cast-options">{plan.cast.refs.map((r,i)=><ZoomImage key={i} src={r.url+'?size=thumb'} original={r.url} alt={r.name}/>)}</div><pre>{plan.prompt}</pre></details>}
 <div className="art-submit"><small>{p.imageModel||'请先配置图片模型'}</small>
 <button className="primary" disabled={busy||!draftReady||!plan?.cast||loaded!==payload||!p.imageModel} onClick={generate}>✧ 生成 {count} 张图片</button></div>
 </section>
 <section className="art-results"><div className="segments">{[['game','当前游戏'],['all','生成历史'],['stars','我的收藏']].map(([v,s])=><button key={v} aria-pressed={scope===v} onClick={()=>{filter(v);compare([])}}>{s}</button>)}</div>
 {err&&<p className="phase-box" role="alert">{err}</p>}
 {pair.length>0&&<div className="phase-box"><button onClick={()=>compare([])}>退出对比</button><div className="art-pair">{comparing.map(t=><div key={t.id}><ImagePreview src={src(t)||''} alt={t.gameName}/>{t.gameName} · {new Date(t.createdAt).toLocaleString()}</div>)}{pair.length===1&&<p>再选一张图片</p>}</div></div>}
 {!rows.length&&<div className="phase-box art-empty">{scope==='game'&&g?.content[target]?<><ImagePreview key={g.content[target]} src={g.content[target]||''} alt={targets[target]}/>当前{targets[target]}</>:<><strong>{scope==='game'?g?.content.name:'暂无图片'}</strong><span>{scope==='stars'?'点击图片下方的星标收藏':'生成的候选图会出现在这里'}</span></>}</div>}
 <div className="art-history">{rows.map(t=>{
 const url=src(t),record=data.games.find(r=>r.id===t.gameId),field=t.image?.target||'homepageImage'
 const notes=(t.steps.find(s=>s.id==='image-review')?.output as {notes?:string[]})?.notes
 return <article key={t.id} className="phase-box">
 <strong>{t.gameName} · {targets[field]}</strong>
 <Progress retry t={t} tasks={data.tasks} csrf={csrf}/>
 {url?<ImagePreview key={url} alt={t.gameName} src={url}/>:<div className="image-placeholder">{status[t.status]}</div>}
 <small>{new Date(t.createdAt).toLocaleString()} · {url&&t.status==='running'?'审核中':status[t.status]}</small>
 {t.error&&<p role="alert">{t.error}</p>}{notes?.map((x,i)=><p key={i}>{x}</p>)}
 <details><summary>参数与出场角色</summary><pre>{[t.provider.imageModel,t.provider.seedream?.size,t.cast?.roles.map(r=>r.name).join('、'),t.image?.prompt||t.cast?.description].join('\n')}</pre></details>
 <div className="phase-actions">
 {url&&<><button disabled={busy} onClick={()=>void act(async()=>{await api('/api/tasks/'+t.id+'/favorite','PUT',{favorite:!t.favorite},csrf);return t.favorite?'已取消收藏':'已收藏'})}>{t.favorite?'★ 已收藏':'☆ 收藏'}</button>
 <a href={url} download={t.gameName+'.png'}>下载</a>
 <button aria-pressed={pair.includes(t.id)} onClick={()=>compare(pair.includes(t.id)?pair.filter(x=>x!==t.id):[...pair.slice(-1),t.id])}>对比</button></>}
 <button onClick={()=>reuse(t)}>复用设置</button>
 {notes?.length?<button onClick={()=>{reuse(t);write(notes.join('；').slice(0,1000))}}>按意见修改</button>:null}
 {url&&record&&(t.status==='succeeded'||canRecover(t))&&<button className="primary" disabled={busy||record.content[field]===url} onClick={()=>adopt(t,record)}>{record.content[field]===url?'已采用':'采用此图'}</button>}
 </div></article>})}</div></section></div>
}
