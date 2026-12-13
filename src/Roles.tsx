import {useState,useEffect} from 'react'
import {api} from './api'
import ImageUpload from './components/ImageUpload'
import ZoomImage from './components/ZoomImage'
import './Roles.css'
export type Role={id:string;name:string;enabled:boolean;species:string;appearance:string;personality:string;locks:string;avoid:string;tags:string;colors:string[];sheet:string;front:string;extra:string}
export type Roster={roles:Role[];revision:number;reference:string;style:string}
export type Cast={roles:Role[];revision:number;description:string;refs:{name:string;url:string}[];lead:string;style:string;mode:string}
const fields={name:'名称',species:'物种 / 形态',appearance:'外观特征',locks:'固定特征',avoid:'禁止事项',personality:'性格与动作',tags:'出场偏好（关键词用顿号分隔）'}
const blank=():Role=>({id:crypto.randomUUID(),name:'',enabled:true,species:'',appearance:'',locks:'',avoid:'',personality:'',tags:'',colors:['#7058cc','#f1edff','#252137'],sheet:'',front:'',extra:''})
export function Portrait({r}:{r:Role}){
 return <span className={'portrait '+(r.front?'':'sheet-face face-'+r.id)}><img src={(r.front||r.sheet)+'?size=preview'} loading="lazy" alt=""/></span>
}
export default function Roles({csrf,onDirtyChange}:{csrf:string;onDirtyChange:(v:boolean)=>void}){
 const [base,setBase]=useState<Roster>(),[data,set]=useState<Roster>(),[id,edit]=useState(''),[filter,pick]=useState(0)
 const [busy,wait]=useState(false),[error,fail]=useState(''),[msg,tell]=useState('')
 const dirty=JSON.stringify(base)!==JSON.stringify(data)
 useEffect(()=>{onDirtyChange(dirty||busy);return()=>onDirtyChange(false)},[dirty,busy,onDirtyChange])
 useEffect(()=>{const target=new URLSearchParams(location.hash.split('?')[1]).get('id');if(target)history.replaceState(null,'','#roles');api<Roster>('/api/roles').then(v=>{setBase(v);set(v);if(v.roles.some(x=>x.id===target))edit(target!)}).catch(e=>fail(e.message))},[])
 if(!data)return <p>{error||'加载中…'}</p>
 const r=data.roles.find(x=>x.id===id)
 function patch(changes:Partial<Role>){set(d=>d&&({...d,roles:d.roles.map(x=>x.id===id?{...x,...changes}:x)}))}
 function back(){if(dirty&&!confirm('放弃未保存的修改？'))return;set(base);edit('');fail('');tell('')}
 async function run(fn:()=>Promise<void>){wait(true);fail('');tell('');try{await fn()}catch(e){fail((e as Error).message)}finally{wait(false)}}
 function save(){void run(async()=>{const d=await api<Roster>('/api/roles','PUT',data,csrf);setBase(d);set(d);edit('');tell('主角团已保存 · v'+d.revision)})}
 const filters=['全部','已启用','已停用']
 const match=(x:Role,i:number)=>!i||x.enabled===(i===1)
 return <section className="roles-view">
 {!id?<><div className="role-bar"><nav>{filters.map((label,i)=><button key={label} aria-pressed={filter===i} onClick={()=>pick(i)}>{label} {data.roles.filter(x=>match(x,i)).length}</button>)}</nav>
 <button onClick={()=>{tell('');edit('@style')}}>画面风格</button>
 <button className="primary" onClick={()=>{const x=blank();set({...data,roles:[...data.roles,x]});edit(x.id);tell('')}}>＋ 新增角色</button></div>
 <div className="role-grid">{data.roles.filter(x=>match(x,filter)).map(x=><article key={x.id}>
 <div className="role-hero" style={{background:x.colors[0]+'18'}}><button className="portrait-open" aria-label={'查看'+x.name+'三视图'} onClick={e=>e.currentTarget.closest('article')?.querySelector<HTMLButtonElement>('.zoom-trigger')?.click()}><Portrait r={x}/></button><span>{x.enabled?'已启用':'已停用'}</span></div>
 <div className="role-body"><strong>{x.name}</strong><small>{x.species}</small><div className="role-bar"><nav>{x.colors.map((c,i)=><i key={i} title={c} style={{background:c}}/>)}</nav>
 <button onClick={()=>{edit(x.id);tell('')}}>编辑</button></div><ZoomImage src={x.sheet+'?size=thumb'} original={x.sheet} alt={x.name+'三视图'}/></div></article>)}</div></>:
 <section className="settings-panel">
 <div className="role-bar"><h2>{r?r.name||'新增角色':'画面风格'}</h2><button disabled={busy} onClick={back}>返回</button></div>
 {r?<><div className="role-bar"><small>ID　{r.id}</small><label><input type="checkbox" checked={r.enabled} onChange={e=>patch({enabled:e.target.checked})}/> 启用</label></div>
 <div className="role-files">{(['sheet','front','extra'] as const).map((k,i)=><ImageUpload key={k} name={k} label={['标准三视图','正面立绘（选填）','补充参考图（选填）'][i]} value={r[k]} csrf={csrf} disabled={busy} onBusyChange={wait} onChange={v=>patch({[k]:v})}/>)}</div>
 <button disabled={busy||!r.sheet} onClick={()=>{if(confirm('调用视觉审核模型分析三视图，按服务商计费。识别结果将填入外观、物种、配色和限制，保存后生效。'))void run(async()=>{patch(await api<Partial<Role>>('/api/roles/identify','POST',{sheet:r.sheet},csrf));tell('请核对识别结果后保存。')})}}>✧ AI 识别角色</button>
 <div className="role-form">{(Object.keys(fields) as (keyof typeof fields)[]).map(k=><label key={k} className="field">{fields[k]}<textarea rows={k==='species'||k==='name'?1:3} maxLength={k==='name'?32:500} value={r[k]} onChange={e=>patch({[k]:e.target.value})}/></label>)}
 <div className="role-bar">{r.colors.map((c,i)=><label key={i}>{['主色','辅助色','配饰色'][i]}<input type="color" value={c} onChange={e=>patch({colors:r.colors.map((v,j)=>i===j?e.target.value:v)})}/>{c}</label>)}</div></div></>:
 <div className="role-form"><ImageUpload name="reference" label="画风参考图" value={data.reference} csrf={csrf} disabled={busy} onBusyChange={wait} onChange={reference=>set(d=>d&&({...d,reference}))}/><label className="field">全局画风<textarea rows={8} maxLength={1500} value={data.style} onChange={e=>set({...data,style:e.target.value})}/></label></div>}
 <div className="form-footer"><button className="primary" disabled={busy||!dirty} onClick={save}>{busy?'处理中…':'保存配置'}</button></div></section>}
 {error&&<p role="alert">{error}</p>}{msg&&<p role="status">{msg}</p>}</section>
}
