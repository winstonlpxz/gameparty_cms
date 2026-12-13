import WorkspaceTools from './WorkspaceTools'
import Roles from './Roles'
import Studio from './Studio'
import { useEffect, useRef, useState } from 'react'
import type { Config } from './types'
import './App.css'
import Icon from './Icon'
import {ThemeToggle} from './Theme'
import Operations from './Operations'
import ProviderSettings,{RuleTabs} from './ProviderSettings'
import type { OperationsPage } from './operations-types'
type Page = 'agent'|'lab'|OperationsPage|'roles'|'rules'|'model'|'history'
const tabs:{id:Page;label:string;icon:string}[]=[{id:'overview',label:'运营工作台',icon:'overview'},{id:'agent',label:'Agent 对话',icon:'agent'},{id:'art',label:'图片工作室',icon:'photo'},{id:'lab',label:'模型实验室',icon:'lab'},{id:'games',label:'游戏列表',icon:'▦'},{id:'tasks',label:'任务记录',icon:'◴'},{id:'reviews',label:'审核与发布',icon:'✓'},{id:'releases',label:'发布记录',icon:'↗'},{id:'roles',label:'主角团配置',icon:'roles'},{id:'rules',label:'规则配置',icon:'▤'},{id:'model',label:'模型配置',icon:'⚙'},{id:'history',label:'版本记录',icon:'◷'}]
const formatDate=(s:string|null)=>s?new Date(s).toLocaleString('zh-CN',{hour12:false}):'初始导入'
function currentPage():Page {
 return tabs.find(tab=>tab.id===window.location.hash.slice(1).split('?')[0])?.id ?? 'overview'
}
function App(){
 const [config,setConfig]=useState<Config|null>(null),[saved,setSaved]=useState(''),[csrf,setCsrf]=useState(''),[page,setPage]=useState<Page>(currentPage),[selected,setSelected]=useState('text-fill'),[query,setQuery]=useState(''),[message,setMessage]=useState(''),[error,setError]=useState(''),[busy,setBusy]=useState(false)
 const [compact,fold]=useState(()=>localStorage.getItem('gp-fold')==='yes')
 const [routeKey,remount]=useState(0)
 const [operationsDirty,setOperationsDirty]=useState(false)
 useEffect(()=>{
   function navigate(){
     const next=currentPage()
     if(next===page&&!location.hash.includes('?'))return
     if(operationsDirty&&!window.confirm('放弃未保存的修改？')){
       window.history.replaceState(null,'','#'+page)
       return
     }
     if(next===page)remount(v=>v+1)
     setPage(next);window.scrollTo(0,0)
   }
   window.addEventListener('hashchange',navigate)
   return ()=>window.removeEventListener('hashchange',navigate)
 },[page,operationsDirty])
 useEffect(()=>{if(message)window.dispatchEvent(new CustomEvent('gp-toast',{detail:message}))},[message])
 const configPage=['rules','history'].includes(page)
 const importRef=useRef<HTMLInputElement>(null)
 const dirty=!!config&&JSON.stringify(config)!==saved
 useEffect(()=>{const abort=new AbortController();fetch('/api/config',{signal:abort.signal}).then(async r=>{if(r.status===401){window.dispatchEvent(new Event('auth-expired'));throw Error('请重新登录。')}if(!r.ok)throw Error('无法读取配置，请检查本地服务。');return r.json()}).then(d=>{setConfig(d.config);setSaved(JSON.stringify(d.config));setCsrf(d.csrf)}).catch(e=>{if(e.name!=='AbortError')setError(e.message)});return()=>abort.abort()},[])
 useEffect(()=>{const warn=(e:BeforeUnloadEvent)=>{if(dirty)e.preventDefault()};window.addEventListener('beforeunload',warn);return()=>window.removeEventListener('beforeunload',warn)},[dirty])
 function update(patch:Partial<Config>){setConfig(c=>c?{...c,...patch}:c);setMessage('');setError('')}
 function editRule(patch:Partial<Config['rules'][number]>){if(config)update({rules:config.rules.map(r=>r.id===selected?{...r,...patch}:r)})}
 async function save(e:React.SubmitEvent<HTMLFormElement>){e.preventDefault();if(!config)return;setBusy(true);setError('');setMessage('');try{const r=await fetch('/api/config',{method:'PUT',headers:{'Content-Type':'application/json','X-CSRF-Token':csrf},body:JSON.stringify(config)});const d=await r.json();if(r.status===401)window.dispatchEvent(new Event('auth-expired'));if(!r.ok)throw Error(d.error);setConfig(d.config);setSaved(JSON.stringify(d.config));setMessage(`已保存配置版本 v${d.config.revision}。`)}catch(e){setError(e instanceof Error?e.message:'保存失败，请重试。')}finally{setBusy(false)}}
 async function logout(){if((dirty||operationsDirty)&&!window.confirm('有未保存的修改，仍要退出吗？'))return;setBusy(true);try{const r=await fetch('/api/auth/logout',{method:'POST',headers:{'X-CSRF-Token':csrf}});if(!r.ok&&r.status!==401)throw Error('退出失败，请重试。');window.location.reload()}catch(e){setError(e instanceof Error?e.message:'退出失败。');setBusy(false)}}
 function exportConfig(){if(!config)return;const blob=new Blob([JSON.stringify({...config,history:[]},null,2)],{type:'application/json'});const url=URL.createObjectURL(blob);const a=document.createElement('a');a.href=url;a.download=`juyoutuan-config-v${config.revision}.json`;a.click();URL.revokeObjectURL(url);setMessage(dirty?'已导出当前草稿。':'已导出当前配置。')}
 async function importConfig(file?:File){if(!file||!config)return;try{if(file.size>2000000)throw Error('配置文件不能超过 2 MB。');const c=JSON.parse(await file.text());if(![1,2].includes(c.schemaVersion)||!Array.isArray(c.rules)||c.rules.length!==4)throw Error('文件不是有效的规则配置。');const rules=config.rules.map(r=>{const x=c.rules.find((v:{id:string})=>v.id===r.id);if(!x||typeof x.content!=='string'||typeof x.title!=='string'||typeof x.enabled!=='boolean')throw Error('规则配置不完整。');return {...r,runtime:x.runtime||r.runtime,title:x.title,content:x.content,enabled:x.enabled}});const r=await fetch('/api/config/preview',{method:'POST',headers:{'Content-Type':'application/json','X-CSRF-Token':csrf},body:JSON.stringify({schemaVersion:2,rules})});const d=await r.json();if(!r.ok)throw Error(d.error);update({rules:d.rules});setMessage('已载入草稿，检查后保存。')}catch(e){setError(e instanceof Error?e.message:'导入失败。')}finally{if(importRef.current)importRef.current.value=''}}
 if(!config)return <main className="loading"><div className="brand-symbol">局</div><h1>局友团运营后台</h1><p role={error?'alert':'status'}>{error||'正在加载…'}</p>{error&&<button onClick={()=>window.location.reload()}>重新加载</button>}</main>
 const rule=config.rules.find(r=>r.id===selected)!
 const visible=config.rules.filter(r=>(r.title+r.category).toLowerCase().includes(query.toLowerCase()))
 return <div className={'shell '+(compact?'compact':'')}><aside className="sidebar"><a className="brand" href="#"><span className="brand-symbol"><Icon name="gamepad" size={26}/></span><span>局友团<small>运营后台</small></span></a><nav aria-label="主导航">{tabs.map((t,i)=><button key={t.id} aria-label={t.label} title={t.label} type="button" className={`nav-item ${page===t.id?'active':''} ${(i===4||i===8)?'nav-section-start':''}`} aria-current={page===t.id?'page':undefined} onClick={()=>{if(page!==t.id)window.location.hash=t.id}}><Icon name={t.id}/><span>{t.label}</span></button>)}</nav><div className="account"><span>局</span><strong>管理员</strong><button type="button" aria-label="退出登录" disabled={busy} onClick={()=>void logout()}><Icon name="logout"/></button></div></aside>
 <div className="workspace-main"><header className="topbar"><div className="bar-title"><button aria-label="切换侧边栏" onClick={()=>{fold(!compact);localStorage.setItem('gp-fold',compact?'no':'yes')}}><Icon name="fold" size={21}/></button><strong>{tabs.find(t=>t.id===page)?.label}</strong></div><div className="topbar-right"><WorkspaceTools page={page} tabs={tabs} csrf={csrf}/><ThemeToggle/><button className="mobile-exit" aria-label="退出登录" onClick={()=>void logout()}><Icon name="logout"/></button></div></header>
 <main><div className={page==='overview'?'sr-only':'page-heading'}><div><h1>{tabs.find(t=>t.id===page)?.label}</h1></div>{configPage&&<div className="heading-actions"><button type="button" onClick={exportConfig}><span aria-hidden="true">↓</span> 导出配置</button><button type="button" onClick={()=>importRef.current?.click()}>导入配置</button><input ref={importRef} hidden type="file" accept=".json,application/json" onChange={e=>void importConfig(e.target.files?.[0])}/></div>}</div>
 {(page==='agent'||page==='lab')&&<Studio key={page} lab={page==='lab'} csrf={csrf}/>}
 {['overview','art','games','tasks','reviews','releases'].includes(page)&&<Operations key={page+routeKey} page={page as OperationsPage} csrf={csrf} onDirtyChange={setOperationsDirty}/>}
 {page==='roles'&&<Roles key={routeKey} csrf={csrf} onDirtyChange={setOperationsDirty}/>}
 {page==='model'&&<ProviderSettings csrf={csrf} onDirtyChange={setOperationsDirty}/>}
 {configPage&&<form id="config-form" method="post" action="/api/config" onSubmit={save} aria-label="配置编辑">
 {page==='rules'&&<section className="rule-workbench"><aside className="rule-list"><div className="section-heading"><h2>规则库</h2><span>4 项规则</span></div><search><label className="sr-only" htmlFor="rule-search">搜索规则</label><input id="rule-search" name="search" type="search" autoCorrect="off" autoCapitalize="none" spellCheck={false} placeholder="搜索规则名称…" value={query} onChange={e=>setQuery(e.target.value)}/></search><div className="rule-items">{visible.map((r,i)=><button type="button" key={r.id} className={`rule-item ${selected===r.id?'selected':''}`} onClick={()=>setSelected(r.id)}><span className={`rule-icon icon-${i%2}`}><Icon name="rules"/></span><span><strong>{r.title}</strong><small>{r.category}<b className={r.enabled?'on':'off'}>{r.enabled?'已启用':'已停用'}</b></small><span className="binding" title={r.runtime?.model}>{r.runtime?.model||"未配置"}</span></span><span className="chevron" aria-hidden="true">›</span></button>)}{!visible.length&&<p className="empty">无匹配规则</p>}</div></aside>
 <div className="rule-editor" key={rule.id}><div className="editor-heading"><div><span className="category-label">{rule.category}</span><h2>{rule.title}</h2></div><label className="toggle-label"><input name="enabled" type="checkbox" checked={rule.enabled} onChange={e=>editRule({enabled:e.target.checked})}/><span>{rule.enabled?'规则已启用':'规则已停用'}</span></label></div><RuleTabs rule={rule} edit={editRule} csrf={csrf}><label className="field" htmlFor="rule-title"><span>规则名称 <em>必填</em></span><input id="rule-title" name="title" required maxLength={100} value={rule.title} onChange={e=>editRule({title:e.target.value})}/></label><div className="content-heading"><label htmlFor="rule-content">规则正文 <em>必填</em></label><span>Markdown</span></div><textarea id="rule-content" name="content" className="rule-content" required maxLength={200000} spellCheck={false} value={rule.content} onChange={e=>editRule({content:e.target.value})}/><div className="content-meta"><span>{rule.content.length.toLocaleString()} 字符</span></div></RuleTabs></div></section>}
 {page==='history'&&<section className="settings-panel"><h2>配置保存记录</h2><p className="muted">保留最近 20 个版本；载入后需保存。</p>{config.history.length?config.history.map(h=><div className="history-row" key={h.revision}><Icon name="history"/><div><strong>配置版本 v{h.revision}</strong><small>{formatDate(h.updatedAt)}</small></div><button type="button" onClick={()=>{update({...h.snapshot,revision:config.revision,updatedAt:config.updatedAt,history:config.history});setMessage(`已载入 v${h.revision} 为草稿，请检查后保存。`)}}>载入为草稿</button></div>):<div className="empty-history"><h3>暂无历史版本</h3></div>}</section>}
 <footer className="savebar"><div><span className={dirty?'dirty-dot':'saved-dot'}/><strong>{dirty?'未保存':'已保存'}</strong></div><div><button type="button" disabled={!dirty||busy} onClick={()=>{setConfig(JSON.parse(saved));setError('');setMessage('已还原为最近保存的配置。')}}>撤销修改</button><button className="primary" type="submit" disabled={busy}>{busy?'正在保存…':'保存配置'}</button></div></footer>
 </form>}<div className="feedback"><div role="alert">{error}</div><div role="status">{message}</div></div></main></div></div>
}
export default App
