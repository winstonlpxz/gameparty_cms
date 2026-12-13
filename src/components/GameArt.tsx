import {canRecover} from "../operations-types"
import {Progress} from '../Progress'
import {Portrait,type Cast} from '../Roles'
import ZoomImage from './ZoomImage'
import {useRef,useState} from 'react'
import {createPortal} from 'react-dom'
import {api} from '../api'
import type {GameContent,GameRecord,OperationsData,TaskRecord} from '../operations-types'
import {ImagePreview} from './ImageUpload'
type Target='homepageImage'|'detailImage'
type Plan={prompt:string;revision:number;cast:Cast}
type Selection={mode:string;ids:string[];lead:string;style:string}
const automatic:Selection={mode:'auto',ids:[],lead:'',style:''}
type Props={target:Target;game:GameContent;revision:number|null;data:OperationsData;csrf:string;dirty:boolean;saved:(g:GameRecord)=>void}
export function GameArt({target,game,revision,data,csrf,dirty,saved}:Props){
 const [visible,setVisible]=useState(false)
 const [selection,select]=useState(automatic)
 const pool=data.roster.roles.filter(r=>r.enabled)
 const dialog=useRef<HTMLDialogElement>(null)
 const [plan,setPlan]=useState<Plan>(),[extra,setExtra]=useState(''),[audit,setAudit]=useState(false)
 const [busy,setBusy]=useState(false),[error,setError]=useState(''),[selected,setSelected]=useState('')
 const [queued,setQueued]=useState<TaskRecord>()
 const jobs=data.tasks.filter(t=>t.gameId===game.id&&t.image?.target===target&&t.gameRevision===revision)
 if(queued&&queued.gameRevision===revision&&!data.tasks.some(t=>t.id===queued.id))jobs.unshift(queued)
 const running=jobs.find(t=>['queued','running'].includes(t.status))
 const task=jobs.find(t=>t.id===selected)||jobs[0]
 const result=task?.steps[0].status==='succeeded'?task.candidate[target]:undefined
 const notes=(task?.steps[1]?.output as {notes?:string[]})?.notes
 const title=target==='homepageImage'?'首页图':'详情图'
 const provider=data.provider
 const body={gameId:game.id,revision,target,content:game}
 const prompt=(plan?.prompt||'')+(extra.trim()?'\n\n补充要求（以图片生成规则为准）：'+extra.trim():'')
 async function act(fn:()=>Promise<void>){
  setError('');setBusy(true)
  try{await fn()}catch(e){setError(e instanceof Error?e.message:'请求失败')}finally{setBusy(false)}
 }
 function refresh(next:Selection){
  select(next);setPlan(undefined)
  void act(async()=>{
   if(revision===null)throw Error('请先保存新游戏，再生成图片。')
   const p=await api<Plan>('/api/images/plan','POST',{...body,selection:next},csrf)
   if(!p.cast)throw Error('请先配置主角团。')
   setPlan(p)
  })
 }
 function open(){
  setVisible(true);setSelected('');setExtra('');setAudit(!!provider.autoAudit);dialog.current?.showModal()
  const previous=data.tasks.find(t=>t.gameId===game.id&&t.cast&&t.image&&t.status==='succeeded'&&game[t.image.target]===t.candidate[t.image.target])?.cast
  const ids=previous?.roles.map(r=>r.id)||[]
  refresh(ids.length&&ids.every(id=>pool.some(r=>r.id===id))?{...automatic,mode:'manual',ids,lead:previous?.lead||''}:automatic)
 }
 const chosen=plan?.cast.roles.map(r=>r.id)||selection.ids
 const checks=(task?.steps[1]?.output as {roles?:{name:string;approved:boolean;note:string}[]})?.roles
 function generate(){
  void act(async()=>{
   const t=await api<TaskRecord>('/api/images/generate','POST',{...body,selection,castRevision:plan?.cast.revision,extra,audit,prompt,configRevision:plan?.revision},csrf)
   setQueued(t);setSelected(t.id)
  })
 }
 function adopt(){
  if(!result||!task||(task.status!=='succeeded'&&!canRecover(task)))return
  if(canRecover(task)&&!confirm('图片审核未完成，仅保存为未审核草稿？'))return
  if(dirty&&!confirm('采用此图将同时保存当前游戏的其他修改，继续吗？'))return
  void act(async()=>{
   const g=await api<GameRecord>('/api/games/'+game.id,'PUT',{revision,content:{...game,[target]:result}},csrf)
   saved(g);dialog.current?.close()
  })
 }
 return <><button type="button" className="primary art-open" onClick={open}>✧ {running?'生成中…':jobs.length?'查看生成结果':game[target]?'重新生成':'AI 生成'}</button>
 {createPortal(<dialog onClose={()=>setVisible(false)} className="art-dialog" ref={dialog} aria-label={'生成'+title} onCancel={e=>{if(e.target===e.currentTarget&&busy)e.preventDefault()}}>
 <header><strong>生成{title}</strong><button type="button" disabled={busy} aria-label="关闭" onClick={()=>dialog.current?.close()}>×</button></header>
 <small>{game.name} · {provider.imageModel||'未配置图片模型'} · {provider.seedream?.size||'1024×1024'}</small>
 {jobs.length>1&&<nav>{jobs.map((j,i)=><button type="button" key={j.id} aria-pressed={j.id===task.id} onClick={()=>setSelected(j.id)}>第 {jobs.length-i} 次</button>)}</nav>}
 {(running||task)&&<Progress retry t={running||task} tasks={data.tasks} csrf={csrf}/>}
 {visible&&result&&<div className="art-pair"><div>当前图片<ImagePreview key={game[target]} src={game[target]||''} alt={'当前'+title}/></div><div>生成结果<ImagePreview key={result} src={result} alt={'生成的'+title}/></div></div>}
 {task?.error&&<p className="task-error">{task.error}</p>}
 {checks?.map(c=><div key={c.name} style={{color:c.approved?'var(--positive)':'var(--danger)'}}>{c.approved?'✓':'×'} {c.name} · {c.note}</div>)}
 {notes&&<p>{task.steps[1].status==='succeeded'?'审核通过':'审核意见'} · {notes.join(' ')}</p>}
 {result&&<footer><a href={result} download={game.name+'-'+title+'.png'}>下载 PNG</a><button type="button" className="primary" disabled={busy||!!running||(task.status!=='succeeded'&&!canRecover(task))} onClick={adopt}>采用此图并保存草稿</button></footer>}
 {!running&&visible&&revision!==null&&<>
 <div className="cast-options"><strong>出场角色</strong>{['智能选择','全员出场','手动选择'].map((v,i)=>{
 const mode=['auto','all','manual'][i]
 return <button type="button" key={mode} disabled={busy} aria-pressed={selection.mode===mode} onClick={()=>refresh({...selection,mode,lead:'',ids:mode==='manual'?chosen:[]})}>{v}</button>})}</div>
 <div className="cast-options">{pool.map(r=><button type="button" key={r.id} disabled={busy} aria-pressed={chosen.includes(r.id)} onClick={()=>refresh({...selection,mode:'manual',ids:chosen.includes(r.id)?chosen.filter(x=>x!==r.id):[...chosen,r.id],lead:r.id===selection.lead?'':selection.lead})}><Portrait r={r}/>{r.name}</button>)}</div>
 <label className="field">主角<select className="select-control" disabled={busy} value={selection.lead} onChange={e=>refresh({...selection,lead:e.target.value})}><option value="">不指定</option>{pool.filter(r=>chosen.includes(r.id)).map(r=><option key={r.id} value={r.id}>{r.name}</option>)}</select></label>
 <div className="cast-options"><strong>画面风格</strong>{['','柔和蜡笔绘本','立体玩偶','扁平涂鸦'].map(v=><button type="button" key={v} disabled={busy} aria-pressed={selection.style===v} onClick={()=>refresh({...selection,style:v})}>{v||'跟随全局'}</button>)}</div>
 {plan&&<details><summary>引用素材 · {plan.cast.refs.length} 张 · 主角团 v{plan.cast.revision}</summary><div className="cast-options">{plan.cast.refs.map((r,i)=><div key={i}><ZoomImage src={r.url+'?size=thumb'} original={r.url} alt={r.name}/><small>{r.name}</small></div>)}</div></details>}
 </>}
 {plan&&!running&&<>
 {notes?.length&&task.status==='failed'?<button type="button" onClick={()=>{setExtra(notes.join('；').slice(0,1000));setAudit(!!provider.canAudit)}}>将审核意见填入补充要求</button>:null}
 <label className="field">补充要求（选填）<textarea rows={2} maxLength={1000} value={extra} onChange={e=>setExtra(e.target.value)} placeholder="例如，增强角色之间的互动感"/></label>
 <details><summary>图片生成规则 v{plan.revision} · 查看完整提示词</summary><pre>{prompt}</pre></details>
 <label><input type="checkbox" disabled={!provider.canAudit} checked={audit} onChange={e=>setAudit(e.target.checked)}/> 生成后审核{!provider.canAudit&&" · 请先配置视觉审核模型"}</label>
 <footer><small>按模型服务商计费</small><button type="button" className="primary" disabled={busy||!provider.imageModel} onClick={generate}>{jobs.length?'重新生成':'开始生成'}</button></footer></>}
 {error&&<p role="alert">{error}</p>}
 </dialog>,document.body)}</>
}
