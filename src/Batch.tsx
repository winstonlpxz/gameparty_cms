import {useState} from 'react'
import type {GameRecord} from './operations-types'
import Select from './components/SelectControl'
import {api} from './api'
const operations=[['homepageImage','生成首页图'],['detailImage','生成详情图'],['text-review','AI 文本审核'],['image-review','AI 首页图审核'],['manual','提交人工审核']]
type Props={games:GameRecord[];ids:string[];change:(v:string[])=>void;csrf:string;load:()=>Promise<unknown>}
export default function Batch({games,ids,change,csrf,load}:Props){
 const [kind,select]=useState('homepageImage'),[busy,lock]=useState(false),[error,fail]=useState('')
 const list=games.filter(g=>ids.includes(g.id))
 async function run(){
 const image=kind.endsWith('Image')
 const title=operations.find(o=>o[0]===kind)![1]
 if(!confirm('为 '+list.length+' 款游戏'+title+'？\n'+list.map(g=>g.content.name).join('、')+(kind==='manual'?'':'\n将发起 '+list.length+' 次模型请求，按服务商计费。')+(image?'结果保留在图片工作室，需手动采用。':'')))return
 lock(true);fail('')
 try{
 await api('/api/tasks/batch','POST',{kind:image?'image-generate':kind,target:image?kind:undefined,items:list.map(g=>({gameId:g.id,revision:g.revision}))},csrf)
 change([]);window.dispatchEvent(new CustomEvent('gp-toast',{detail:'已提交 '+list.length+' 项任务'}));await load()
 }catch(e){fail((e as Error).message)}finally{lock(false)}
 }
 return <div className="batch-bar">
 <button disabled={busy} onClick={()=>change(games.slice(0,30).map(g=>g.id))}>{games.length>30?'选前 30 款':'全选筛选结果'}</button>
 <span>已选 {list.length}</span>
 <Select label="批量操作" disabled={busy} value={kind} onValueChange={select} options={operations.map(([value,label])=>({value,label}))}/>
 <button className="primary" disabled={busy||!list.length||list.length>30} onClick={()=>void run()}>提交任务</button>
 <button disabled={busy} onClick={()=>change([])}>清空</button>
 {error&&<p role="alert">{error}</p>}</div>
}
