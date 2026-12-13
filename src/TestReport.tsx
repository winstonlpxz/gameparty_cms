import {useEffect,useState} from 'react'
export type Report={ms:number;usage?:{total_tokens?:number};output:Record<string,unknown>&{approved?:boolean;notes?:string[];roles?:{name:string;approved:boolean;note:string}[]}}
export function TestProgress({stages}:{stages:string[]}){
 const [seconds,tick]=useState(0)
 useEffect(()=>{const start=Date.now(),timer=setInterval(()=>tick(Math.floor((Date.now()-start)/1000)),1000);return()=>clearInterval(timer)},[])
 return <section className="progress-box"><div className="rt-stage"><strong role="status">{stages.at(-1)}</strong><span>{seconds} 秒</span></div><div className="rt-track" role="progressbar" aria-label="测试进度"/><small>{stages.slice(0,-1).map(s=>'✓ '+s).join('　')}</small></section>
}
const labels:Record<string,string>={name:'游戏名称',players:'人数分组',type:'类型',playerMin:'最少人数',playerMax:'最多人数',duration:'时长',cardDescription:'简介',rules:'玩法',tags:'标签',voiceScript:'语音脚本',detailIntro:'详情',preparation:'准备',tips:'提示',softRules:'可选规则',gameTools:'道具'}
export function TestReport({report,gen}:{report:Report;gen:boolean}){
 const o=report.output,review=typeof o.approved==='boolean'
 return <section className="rt-report"><div className="rt-stage"><strong style={{color:review&&!o.approved?'var(--danger)':'var(--positive)'}}>{review?o.approved?'审核通过':'审核未通过':'生成完成'}</strong><small>{(report.ms/1000).toFixed(1)} 秒 {report.usage?.total_tokens?' · '+report.usage.total_tokens+' tokens':''}</small></div>
 {review?<>{Array.isArray(o.roles)&&o.roles.map((r,i)=><p key={i}><b>{r.approved?'✓':'×'} {r.name}</b>　{r.note}</p>)}
 {!!o.notes?.length&&<h4>审核意见 · {o.notes.length}</h4>}
 {o.notes?.map((note,i)=>{
 const text=note.replace(/^【AI[:：]】\s*/,'')
 const parts=text.match(/^(.{1,35}?)(?:[（(](high|medium|low)[)）])?[：:]\s*([\s\S]*)$/i)
 const [issue,...suggestion]=(parts?.[3]||text).split(/(?=建议[：:改将统一在补])/)
 return <article key={i}><b>{i+1}. {parts?.[1]||'审核意见'}</b> {parts?.[2]&&<small>{{high:'高',medium:'中',low:'低'}[parts[2].toLowerCase()]}优先级</small>}<p>{issue}</p>{suggestion.length>0&&<p className="rt-advice">{suggestion.join('')}</p>}</article>
 })}</>:!gen&&Object.entries(o).filter(([k,v])=>labels[k]&&String(v||'')).map(([k,v])=><article key={k}><b>{labels[k]}</b><p>{Array.isArray(v)?v.join('\n'):String(v)}</p></article>)}
 <details><summary>原始响应</summary><pre>{JSON.stringify(report,null,2)}</pre></details></section>
}
