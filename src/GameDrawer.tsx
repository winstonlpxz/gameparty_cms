import RevisionPanel from './RevisionPanel'
import {useEffect,useRef,useState,type ReactNode} from 'react'
import type {GameContent,GameRecord,TaskRecord} from './operations-types'
type Props={children:ReactNode;game:GameContent;current?:GameRecord|null;revision:number|null;dirty:boolean;busy:boolean;close:()=>void;prev?:()=>void;next?:()=>void;tab:string;tasks:TaskRecord[];message:string;error:string;restore:(v:GameContent)=>void}
import {draftKey} from './draft'
export default function GameDrawer({children,game,current,revision,dirty,busy,close,prev,next,tab,tasks,message,error,restore}:Props){
 const ref=useRef<HTMLDialogElement>(null)
 const [wide,expand]=useState(false),[section,pick]=useState(tab)
 const key=draftKey(current?.id)
 const undo=useRef<GameContent[]>([]),redo=useRef<GameContent[]>([]),last=useRef(game),skip=useRef(false)
 const saved=useRef<HTMLElement>(null)
 function travel(back:boolean){
  const entry=(back?undo:redo).current.pop()
  if(!entry)return
  ;(back?redo:undo).current.push(game)
  skip.current=true;restore(entry)
 }
 useEffect(()=>{
  if(last.current===game)return
  if(!skip.current&&JSON.stringify(last.current)!==JSON.stringify(game)){
   undo.current.push(last.current);if(undo.current.length>80)undo.current.shift()
   redo.current=[]
  }
  skip.current=false;last.current=game
 },[game])
 const [backup,remember]=useState<GameContent|null>(()=>{
  try{const item=JSON.parse(localStorage.getItem(key)||'null');return item?.content||null}catch{return null}
 })
 useEffect(()=>{
  const d=ref.current!
  d.showModal();d.scrollTop=0
  function shortcut(e:KeyboardEvent){
   if(!(e.metaKey||e.ctrlKey)||e.key.toLowerCase()!=='s')return
   e.preventDefault()
   if(document.querySelectorAll('dialog[open]').length===1&&d.dataset.dirty==='true'&&!d.querySelector('button[type=submit]:disabled'))d.querySelector('form')?.requestSubmit()
  }
  window.addEventListener('keydown',shortcut)
  return()=>{window.removeEventListener('keydown',shortcut);d.close()}
 },[])
 useEffect(()=>{
  const d=ref.current!
  d.scrollTop=0
  if(section==='审核')d.querySelector('.workflow-actions')?.scrollIntoView({block:'nearest'})
 },[section])
 useEffect(()=>{
  if(dirty)try{localStorage.setItem(key,JSON.stringify({content:game,revision}));if(saved.current)saved.current.textContent='已自动暂存至本机'}catch{if(saved.current)saved.current.textContent='本机暂存失败，请手动保存'}
  else if(!backup)try{localStorage.removeItem(key)}catch{/* storage unavailable */}
 },[dirty,key,game,revision,backup])
 const history=tasks.filter(t=>t.gameId===current?.id)
 return <dialog className={'game-drawer '+(wide?'wide':'')} aria-label="游戏编辑" ref={ref} data-part={section} data-dirty={dirty}
 onCancel={e=>{if(e.target!==e.currentTarget)return;e.preventDefault();if(!busy)close()}}
>
 <header><div><h1>{current?game.name:'新增游戏'}</h1><button title="上一款" aria-label="上一款" disabled={!prev||busy} onClick={prev}>‹</button><button title="下一款" aria-label="下一款" disabled={!next||busy} onClick={next}>›</button><button onClick={()=>expand(!wide)}>{wide?'收起':'全屏'}</button><button disabled={busy} onClick={close} aria-label="返回列表">×</button></div>
 <nav>{['基础信息','游戏规则','图片','审核','历史'].map(v=><button key={v} aria-pressed={v===section} onClick={()=>pick(v)}>{v}</button>)}<button disabled={busy} onClick={()=>travel(true)}>撤销</button><button disabled={busy} onClick={()=>travel(false)}>重做</button></nav>
 {dirty&&<small ref={saved}/>}
 {backup&&!dirty&&<div className="draft-prompt">发现本机暂存内容，请核对后保存<button onClick={()=>{restore(backup);remember(null)}}>恢复</button><button onClick={()=>{localStorage.removeItem(key);remember(null)}}>丢弃</button></div>}
 {error&&<p role="alert">{error}</p>}{message&&<p role="status" className="gp-toast">{message}</p>}
 </header>
 {section==='图片'&&current&&!dirty&&<div className="phase-actions drawer-link"><a href={'#art?id='+current.id}>进入图片工作室 ↗</a></div>}
 {children}
 {section==='审核'&&(!current||dirty)&&<p>请先保存游戏，再提交审核。</p>}
 {section==='历史'&&<div className="game-history">{current&&<RevisionPanel game={game} restore={g=>{restore(g);pick('基础信息')}}/>}<h3>任务历史</h3>{!history.length&&<p>暂无任务记录</p>}{history.map(t=><details key={t.id}><summary>{new Date(t.createdAt).toLocaleString()} · {t.gameName} · {t.status==='succeeded'?'完成':t.status==='failed'?'失败':'进行中'}</summary>{t.events.map((v,i)=><p key={i}>{v.message}</p>)}{t.reviewNote}</details>)}</div>}
 </dialog>
}
