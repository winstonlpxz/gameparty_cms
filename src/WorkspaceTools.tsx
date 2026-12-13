import {Progress} from './Progress'
import {useEffect,useRef,useState} from 'react'
import {api} from './api'
import type {OperationsData} from './operations-types'
import Icon from './Icon'
const states:Record<string,string>={cancelled:'已取消',queued:'排队中',running:'处理中',succeeded:'已完成',failed:'失败'}
const kinds:Record<string,string>={'text-review':'文本审核','text-fill':'文本生成','image-review':'图片审核','image-generate':'首页图生成','text-pipeline':'文本流程',manual:'人工审核',pipeline:'完整流程'}
type Props={tabs:{id:string;label:string;icon:string}[];csrf:string;page:string}
export default function WorkspaceTools({tabs,csrf,page}:Props){
 const [data,set]=useState<OperationsData>(),[mode,show]=useState(''),[query,search]=useState(''),[notice,notify]=useState(''),[error,fail]=useState(''),[busy,lock]=useState(false)
 const panel=useRef<HTMLDialogElement>(null),last=useRef<Map<string,string>>(new Map())
 useEffect(()=>{
  let alive=true
  function receive(d:OperationsData){
   if(!alive)return
   for(const t of d.tasks){
    const previous=last.current.get(t.id)
    if(previous&&previous!==t.status&&['succeeded','failed'].includes(t.status))notify(t.gameName+' · '+states[t.status])
   }
   last.current=new Map(d.tasks.map(t=>[t.id,t.status]))
   set(d)
  }
  const onData=(e:Event)=>receive((e as CustomEvent).detail)
  const toast=(e:Event)=>notify((e as CustomEvent).detail)
  window.addEventListener('gp-ops',onData);window.addEventListener('gp-toast',toast)
  const poll=()=>{if(!document.hidden)void api<OperationsData>('/api/operations').then(receive).catch(()=>{if(alive)fail('任务加载失败，请稍后再试。')})}
  const timer=['overview','art','games','tasks','reviews','releases'].includes(page)?undefined:setInterval(poll,6000)
  if(timer)poll()
  const stream=new EventSource('/api/tasks/events')
  stream.onmessage=()=>window.dispatchEvent(new Event('gp-refresh'))
  if(timer)window.addEventListener('gp-refresh',poll)
  return()=>{alive=false;stream.close();window.removeEventListener("gp-refresh",poll);clearInterval(timer);window.removeEventListener('gp-ops',onData);window.removeEventListener('gp-toast',toast)}
 },[page])
 useEffect(()=>{if(notice){const id=setTimeout(()=>notify(''),3600);return()=>clearTimeout(id)}},[notice])
 function open(m:string){search('');fail('');show(m)}
 useEffect(()=>{
  const shortcut=(e:KeyboardEvent)=>{if((e.metaKey||e.ctrlKey)&&e.key.toLowerCase()==='k'&&!document.querySelector('dialog[open]')){e.preventDefault();open('find')}}
  window.addEventListener('keydown',shortcut);return()=>window.removeEventListener('keydown',shortcut)
 },[])
 useEffect(()=>{if(mode){panel.current?.showModal();panel.current?.querySelector('input')?.focus()}},[mode])
 const tasks=data?.tasks||[]
 const active=tasks.filter(t=>['queued','running'].includes(t.status))
 const ordered=[...active,...tasks.filter(t=>!active.includes(t))]
 const results=[...tabs.map(t=>[t.label,t.id,t.icon,'功能']),...(data?.games||[]).map(g=>[g.content.name,'games?id='+g.id,'gamepad','游戏']),...(data?.roster.roles||[]).map(r=>[r.name,'roles?id='+r.id,'roles','角色']),...tasks.map(t=>[t.gameName+' · '+(kinds[t.kind]||t.kind),'tasks?id='+t.id,'tasks','任务'])].filter(r=>r.join(' ').toLowerCase().includes(query.trim().toLowerCase()))
 function jump(link:string){panel.current?.close();location.hash=link}
 async function retry(id:string){
  if(!confirm('从失败步骤重试，模型调用可能产生费用。继续吗？'))return
  lock(true);fail('')
  try{const r=await api<{id:string}>('/api/tasks/'+id+'/retry','POST',{},csrf);jump('tasks?id='+r.id)}
  catch(e){fail((e as Error).message)}finally{lock(false)}
 }
 return <>
 <button className="omni" aria-label="全局搜索" onClick={()=>open('find')}><Icon name="search"/><span>搜索游戏、角色或功能…</span><kbd>⌘ K</kbd></button>
 <button className="bell" aria-label="任务中心" onClick={()=>open('jobs')}><Icon name="bell" size={21}/>{active.length>0&&<b>{active.length}</b>}</button>
 <dialog className="command-panel" ref={panel} onClose={()=>show('')} aria-label={mode==='find'?'全局搜索':'任务中心'} onClick={e=>{if(e.target===panel.current)panel.current.close()}}>
 <div><header>{mode==='find'?<input type="search" placeholder="搜索游戏、角色、任务或功能" aria-label="搜索" value={query} onChange={e=>search(e.target.value)} onKeyDown={e=>{if(!e.nativeEvent.isComposing&&e.key==='Enter'&&results.length)jump(results[0][1])}}/>:<h2>任务中心 · {active.length} 项进行中</h2>}<button aria-label="关闭" onClick={()=>panel.current?.close()}>×</button></header>
 {error&&<p role="alert">{error}</p>}
 {mode==='find'?<>{results.map(([name,path,icon,type])=><button key={path} onClick={()=>jump(path)}><Icon name={icon}/>{name}<small>{type}</small></button>)}{!results.length&&<p>未找到结果</p>}</>:<>
 {ordered.slice(0,20).map(t=><div className="job-entry" key={t.id}><button onClick={()=>jump('tasks?id='+t.id)}>{t.gameName} · {t.image?.target==='detailImage'?'详情图生成':kinds[t.kind]||t.kind}<small>{states[t.status]}</small></button><Progress t={t} tasks={tasks} csrf={csrf}/>
 {t.status==='failed'&&data?.games.some(g=>g.id===t.gameId&&g.revision===t.gameRevision)&&<button disabled={busy} onClick={()=>void retry(t.id)}>重试</button>}</div>)}
 {!tasks.length&&<p>暂无任务</p>}<button onClick={()=>jump('tasks')}>全部任务 ↗</button></>}
 </div></dialog>
 {notice&&<div role="status" className="gp-toast">{notice}</div>}
 </>
}
