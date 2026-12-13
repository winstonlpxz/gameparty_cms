import {useEffect,useState,type ReactNode} from 'react'
import {api} from './api'
import type {Rule} from './types'
import type {OperationsData} from './operations-types'
import Select from './components/SelectControl'
import {runTest} from './runTest'
import {TestReport,TestProgress,type Report} from './TestReport'
import ImageUpload from './components/ImageUpload'
import ZoomImage from './components/ZoomImage'
import './Runtime.css'
type Model={id:string;vision?:boolean;enabled:boolean}
type Link={id:string;name:string;image:boolean;url:string;models:Model[];hasKey:boolean;key?:string}
export type Params={model:string;connection:string;temperature:number;topP:number;maxTokens:number;json:boolean;timeout:number;size:string;background:string;response_format:string;watermark:boolean;autoAudit:boolean;edge:number;refEdge:number;refs:boolean;extra:string}
const fresh={id:'',name:'',url:'',image:false,models:[{id:'',enabled:true}],hasKey:false}
const options=(values:string[])=>values.map(value=>({value,label:value}))
export default function ProviderSettings({csrf,onDirtyChange}:{csrf:string;onDirtyChange:(v:boolean)=>void}){
 const [all,list]=useState<Link[]>([]),[c,set]=useState<Link>(),[dirty,mark]=useState(false),[msg,say]=useState(''),[busy,lock]=useState(false),[preview,show]=useState('')
 useEffect(()=>{void api<Link[]>('/api/provider').then(rows=>{list(rows);set(rows[0])}).catch(e=>say(e.message))},[])
 useEffect(()=>{onDirtyChange(dirty);return()=>onDirtyChange(false)},[dirty,onDirtyChange])
 if(!c)return <p>{msg||'正在读取连接…'}</p>
 function choose(row:Link){if(dirty&&!confirm('放弃未保存的修改？'))return;set(row);mark(false);say('');show('')}
 const patch=(p:Partial<Link>)=>{set({...c,...p});mark(true);say('')}
 async function submit(model?:string){
  if(!c||busy||model&&c.image&&!c.models.find(m=>m.id===model)?.vision&&!confirm('将生成一张测试图，可能产生费用。继续吗？'))return
  lock(true);say('');show('')
  try{
   if(model){const r=await api<{ms:number;preview?:string}>('/api/provider/check','POST',{connection:c.id,model},csrf);say(model+' · 已连通 · '+r.ms+' ms');show(r.preview||'')}
   else{const rows=await api<Link[]>('/api/provider','PUT',c,csrf);list(rows);set(rows.find(r=>r.id===c.id)||rows.at(-1));mark(false);say('连接已保存')}
  }catch(e){say((e as Error).message)}finally{lock(false)}
 }
 return <section className="phase-box runtime">
 <div className="phase-actions">{all.map(r=><button key={r.id} disabled={busy} aria-pressed={r.id===c.id} onClick={()=>choose(r)}>{r.name}</button>)}<button disabled={busy} onClick={()=>choose(fresh)}>＋ 添加连接</button></div>
 <fieldset disabled={busy}><div className="rt-grid">
 <label className="field">连接名称<input value={c.name} onChange={e=>patch({name:e.target.value})}/></label>
 <label className="field">API 格式<Select label="API 格式" value={c.image?'Images API':'Chat Completions'} options={options(['Chat Completions','Images API'])} onValueChange={v=>patch({image:v==='Images API'})}/></label>
 <label className="field">Base URL<input value={c.url} onChange={e=>patch({url:e.target.value})}/></label>
 <label className="field">API Key<input type="password" autoComplete="new-password" value={c.key||''} placeholder={c.hasKey?'已配置 · 留空保留':'输入密钥'} onChange={e=>patch({key:e.target.value})}/></label></div>
 <h3>可用模型</h3>
 {c.models.map((m,i)=>{
 const update=(p:Partial<Model>)=>patch({models:c.models.map((x,n)=>i===n?{...x,...p}:x)})
 return <div className="rt-model" key={i}>
 <input aria-label="模型 ID" value={m.id} placeholder="模型 ID" onChange={e=>update({id:e.target.value})}/>
 {c.image?<strong>{m.vision?"视觉审核":"图片生成"}</strong>:<label><input type="checkbox" checked={!!m.vision} onChange={e=>update({vision:e.target.checked})}/> 视觉</label>}
 <label><input type="checkbox" checked={m.enabled} onChange={e=>update({enabled:e.target.checked})}/> 启用</label>
 <button disabled={dirty||!m.enabled} onClick={()=>void submit(m.id)}>测试连通性</button>
 <button aria-label="移除模型" disabled={c.models.length===1} onClick={()=>patch({models:c.models.filter(x=>x!==m)})}>×</button></div>})}
 <div className="phase-actions"><button onClick={()=>patch({models:[...c.models,{id:'',enabled:true}]})}>＋ 添加模型</button>{c.image&&<button onClick={()=>patch({models:[...c.models,{id:c.models.some(m=>m.vision)?"":"doubao-seed-2-0-lite-260215",enabled:true,vision:true}]})}>＋ 添加视觉审核模型</button>}<button className="primary" disabled={!dirty} onClick={()=>void submit()}>保存连接</button></div></fieldset>
 <p role="status">{busy?'请求中…':msg}</p>{preview&&<ZoomImage src={preview+'?size=preview'} original={preview} alt="测试图"/>}</section>
}
export function RuleTabs({rule,edit,csrf,children}:{rule:Rule;edit:(p:Partial<Rule>)=>void;csrf:string;children:ReactNode}){
 const [report,result]=useState<Report>(),[stages,steps]=useState<string[]>([])
 const [sample,upload]=useState(''),[uploading,wait]=useState(false)
 const [tab,open]=useState(0),[links,list]=useState<Link[]>([]),[data,load]=useState<OperationsData>(),[game,pick]=useState(''),[target,field]=useState('homepageImage'),[msg,say]=useState(''),[busy,lock]=useState(false),[preview,show]=useState('')
 useEffect(()=>{void api<Link[]>('/api/provider').then(list).catch(e=>say(e.message))},[])
 useEffect(()=>{if(tab===2&&!data)void api<OperationsData>('/api/operations').then(d=>{load(d);pick(d.games[0]?.id||'')}).catch(e=>say(e.message))},[tab,data])
 const s=rule.runtime,gen=rule.id==='image-generate',audit=rule.id==='image-review'
 const models=links.filter(c=>c.hasKey).flatMap(c=>c.models.filter(m=>m.enabled&&(audit?m.vision&&!/seedream/i.test(m.id):gen?c.image&&!m.vision:!c.image)).map(m=>({label:c.name+' / '+m.id,value:c.id+'|'+m.id})))
 function patch(p:Partial<Params>){edit({runtime:{...s,...p}})}
 function num(k:keyof Params,title:string,min:number,max:number,step=1){return <label className="field">{title}<input type="number" min={min} max={max} step={step} value={Number(s[k])} onChange={e=>patch({[k]:+e.target.value})}/></label>}
 function select(k:keyof Params,title:string,values:string[]){return <label className="field">{title}<Select label={title} value={String(s[k])} options={options(values)} onValueChange={v=>patch({[k]:typeof s[k]==='number'?+v:v})}/></label>}
 function toggle(k:keyof Params,title:string){return <label><input type="checkbox" checked={!!s[k]} onChange={e=>patch({[k]:e.target.checked})}/> {title}</label>}
 async function test(){
  if(!confirm('使用当前草稿调用模型，可能产生费用。继续吗？'))return
  lock(true);show('');say('')
  result(undefined);steps(['提交请求'])
  try{const r=await runTest({gameId:game,rule,target,sample},csrf,v=>steps(prev=>[...prev,v]));if(gen)show(String(r.output[target]));result(r)}
  catch(e){say((e as Error).message)}finally{lock(false)}
 }
 const fixed=!gen&&/(^|\/)kimi-k3(?:[.-]|$)/i.test(s?.model||'')
 const key=s?.connection+'|'+s?.model
 return <div className="runtime"><div className="phase-actions">{['规则内容','模型与参数','运行测试'].map((v,i)=><button key={v} type="button" disabled={busy} aria-pressed={tab===i} onClick={()=>{open(i);result(undefined);say('');show('')}}>{v}</button>)}</div>
 {!tab?children:!s?<p>请保存后配置模型</p>:tab===1?<><label className="field">{audit?'视觉审核模型':'执行模型'}<Select label="执行模型" options={[{value:'',label:'未配置'},...models]} value={models.some(m=>m.value===key)?key:''} onValueChange={v=>{const [connection,model='']=v.split('|');patch({connection,model})}}/></label>
 {audit&&<small>即梦连接可在 <a href="#model">模型配置</a> 中添加视觉审核模型，共用密钥。Seedream 仅用于生图。</small>}{!models.length&&!audit&&<a href="#model">前往模型配置添加兼容模型 ↗</a>}
 <div className="rt-grid">{gen?<>{select('size','图片尺寸',[...new Set(['1K','1.5K','2K','1872x2080','1024x1024','2048x2048','2048x1536','1536x2048','2560x1440','1440x2560','3840x2160',s.size])])}
 <label className="field">自定义尺寸<input value={s.size} onChange={e=>patch({size:e.target.value})}/></label>
 {select('background','背景',['auto','transparent','opaque'])}{select('response_format','PNG 返回方式',['url','b64_json'])}{toggle('watermark','水印')}{toggle('autoAudit','默认生成后审核')}</>:<>
 {fixed?<small>使用 Kimi K3 默认采样参数</small>:<>{num('temperature','随机度',0,2,.01)}{num('topP','Top P',.01,1,.01)}</>}{num('maxTokens','最大输出 Tokens',256,32768)}
 {audit&&<>{select('edge','待审图最长边 (px)',['512','768','1024','1536','2048'])}{select('refEdge','参考图最长边 (px)',['512','768','1024'])}{toggle('refs','附带角色参考图并逐一审核')}</>}
 {toggle('json','强制 JSON 输出')}</>}{num('timeout','超时（秒）',10,300)}</div>
 <details><summary>扩展参数 · JSON</summary><small>{gen?'seed':'seed / frequency_penalty / presence_penalty'}</small><textarea value={s.extra} onChange={e=>patch({extra:e.target.value})}/></details></>:<>
 <strong>{s.model||'请先选择模型'}</strong><div className="rt-grid"><Select label="测试游戏" options={data?.games.map(g=>({value:g.id,label:g.content.name}))||[]} disabled={busy} value={game} onValueChange={v=>{pick(v);result(undefined);show("")}}/>
 {(gen||audit)&&<Select label="图片位置" options={[{label:'首页图',value:'homepageImage'},{label:'详情图',value:'detailImage'}]} disabled={busy} value={target} onValueChange={v=>{field(v);result(undefined);show("")}}/>}</div>
 {audit&&<ImageUpload name="test-image" label="测试图片 · 留空使用游戏配图" csrf={csrf} value={sample} disabled={busy} onChange={v=>{upload(v);result(undefined)}} onBusyChange={wait}/>}
 <button type="button" className="primary" disabled={!s.model||!game||busy||uploading} onClick={()=>void test()}>{busy?'模型处理中…':'测试当前草稿'}</button>
 {busy&&<TestProgress stages={stages}/>}{report&&<TestReport report={report} gen={gen}/>}
 <details><summary>请求预览</summary><pre>{JSON.stringify({game,...(gen||audit?{target}:{}),connection:s.connection,model:s.model,timeout:s.timeout,...(gen?{size:s.size,background:s.background,response_format:s.response_format,watermark:s.watermark,output_format:'png',stream:false}:{...(!fixed?{temperature:s.temperature,top_p:s.topP}:{}),max_tokens:s.maxTokens,...(s.json?{response_format:{type:'json_object'}}:{}),...(audit?{edge:s.edge,refs:s.refs,...(s.refs?{refEdge:s.refEdge}:{})}:{})}),...(s.extra&&s.extra!=='{}'?{extra:s.extra}:{})},null,2)}</pre></details>
 {preview&&<ZoomImage src={preview+'?size=preview'} original={preview} alt="试生成"/>}</>}
 {msg&&<pre role="status">{msg}</pre>}</div>
}
