import {useState,useEffect} from 'react'
import {api} from './api'
import {ImagePreview} from './components/ImageUpload'
import type {GameContent,GameRecord} from './operations-types'
const fields:Record<string,string>={name:'名称',rules:'核心玩法',voiceScript:'语音引导',playerMin:'最少人数',playerMax:'最多人数',players:'人数分组',type:'类型',tags:'标签',cardDescription:'卡片简介',detailIntro:'详情简介',duration:'时长',preparation:'准备',tips:'提示',softRules:'软规则',gameTools:'游戏小工具',homepageImage:'首页图片',detailImage:'详情图片'}
type Snapshot=Pick<GameRecord,'revision'|'updatedAt'|'content'>
export default function RevisionPanel({game,restore}:{game:GameContent;restore:(g:GameContent)=>void}){
 const [rows,set]=useState<Snapshot[]>([]),[a,left]=useState(1),[b,right]=useState(-1),[error,fail]=useState('')
 useEffect(()=>{api<Snapshot[]>('/api/games/'+game.id+'/versions').then(set).catch(e=>fail(e.message))},[game.id])
 if(!rows.length)return <p>{error||'加载历史版本…'}</p>
 const old=rows[a]||rows[0],from=old.content,to=rows[b]?.content||game
 const keys=Array.from(new Set([...Object.keys(from),...Object.keys(to)])).filter(k=>JSON.stringify(from[k as keyof GameContent])!==JSON.stringify(to[k as keyof GameContent]))
 const options=rows.map((r,i)=><option key={i} value={i}>v{r.revision} · {new Date(r.updatedAt).toLocaleString('zh-CN')}</option>)
 function value(g:GameContent,k:string){
 const v=g[k as keyof GameContent]
 return ['homepageImage','detailImage'].includes(k)?<ImagePreview key={String(v)} alt={fields[k]} src={String(v||'')}/>:<pre>{Array.isArray(v)?v.join('\n'):String(v??'—')}</pre>
 }
 return <section className="versions"><h3>版本对比</h3><div className="art-pair">
 <select aria-label="原版本" value={rows[a]?a:0} onChange={e=>left(Number(e.target.value))}>{options}</select>
 <select aria-label="对比版本" value={b} onChange={e=>right(Number(e.target.value))}><option value="-1">编辑中</option>{options}</select></div>
 {keys.map(k=><div key={k}><h4>{fields[k]||k}</h4><div className="art-pair">{value(from,k)}{value(to,k)}</div></div>)}
 {!keys.length&&<p>内容一致</p>}
 <button disabled={JSON.stringify(from)===JSON.stringify(game)} onClick={()=>restore(structuredClone(from))}>载入 v{old.revision} 至编辑器</button></section>
}
