import {canRecover} from "./operations-types"
import {useEffect,useState} from 'react'
import {api} from './api'
import type {TaskRecord} from './operations-types'
import {Portrait} from './Roles'
export function Progress({t,tasks,csrf,retry=false}:{t:TaskRecord;tasks:TaskRecord[];csrf:string;retry?:boolean}){
 const [now,tick]=useState(()=>Date.now()),[error,warn]=useState(''),[busy,lock]=useState(false)
 const queue=t.status==='queued',live=queue||t.status==='running',step=t.steps.find(s=>s.status==='running')
 useEffect(()=>{if(!live)return;const timer=setInterval(()=>tick(Date.now()),1000);return()=>clearInterval(timer)},[live])
 if(!live&&!(retry&&canRecover(t)))return null
 const batch=t.batchId?tasks.filter(j=>j.batchId===t.batchId):[]
 const ahead=tasks.filter(j=>j.status==='queued').reverse().findIndex(j=>j.id===t.id)
 const label=queue?'排队中 · 第 '+Math.max(1,ahead+1)+' 位':step?.id==='image-review'?'图片审核中':t.events.at(-1)?.message||'准备中'
 const times=tasks.filter(j=>j.provider.imageModel===t.provider.imageModel&&!j.retryOf).flatMap(j=>j.steps.filter(s=>s.id==='image-generate'&&s.status==='succeeded'&&s.finishedAt&&s.startedAt).map(s=>Date.parse(s.finishedAt!)-Date.parse(s.startedAt!))).slice(0,20).sort((a,b)=>a-b)
 async function act(){
  if(!queue&&!confirm('仅重新审核已生成的图片，可能产生审核费用。继续吗？'))return
  lock(true);warn('')
  try{await api('/api/tasks/'+t.id+(queue?'/cancel':'/retry'),'POST',{},csrf);window.dispatchEvent(new Event('gp-refresh'))}catch(e){warn((e as Error).message);lock(false)}
 }
 return <div className="progress-box">
 {live?<><div className="rt-stage"><strong>{label}</strong><span>{Math.max(0,Math.floor((now-Date.parse(step?.startedAt||t.createdAt))/1000))} 秒</span></div>
 <div className="rt-track" role="progressbar" aria-label={label}/>
 {batch.length>1&&<small>本批已结束 {batch.filter(x=>!['queued','running'].includes(x.status)).length} / {batch.length}　</small>}
 {times.length>=3&&step?.id==='image-generate'&&<small>近期生图中位耗时 {Math.round(times[Math.floor(times.length/2)]/1000)} 秒</small>}
 <div className="rt-cast">{t.cast?.roles.map(r=><span key={r.id} title={r.name}><Portrait r={r}/></span>)}</div>
 <details><summary>查看过程</summary>{t.events.map((e,i)=><div key={i}>{new Date(e.at).toLocaleTimeString()} · {e.message}</div>)}<pre>{t.image?.prompt}</pre></details></>:<small>已保留生成结果</small>}
 {((queue&&t.image)||!live)&&<button type="button" disabled={busy} onClick={()=>void act()}>{queue?'取消排队':busy?'已提交':'仅重试审核'}</button>}
 {error&&<p role="alert">{error}</p>}</div>
}
