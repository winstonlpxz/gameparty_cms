import {useState} from 'react'
import Icon from './Icon'
import ZoomImage from './components/ZoomImage'
import type {OperationsData,GameRecord} from './operations-types'
import {matchesArt} from './artFilters'
import './Overview.css'

function go(path:string){window.location.hash=path}
const symbols:[RegExp,string][]=[[/西瓜/,'🍉'],[/数字/,'🔢'],[/脑筋/,'💡'],[/手指|猜拳/,'✌️'],[/真心|冒险/,'🃏'],[/传话|歌曲/,'🎙️'],[/骰/,'🎲'],[/鸭/,'🦆'],[/猴/,'🐒'],[/土豆/,'🥔'],[/萝卜/,'🥕'],[/眼/,'👀'],[/名字|姓名/,'🏷️'],[/emoji/i,'🤩'],[/贪吃/,'🍕'],[/诗|造句|加字/,'✍️']]
function Cover({g,open}:{g:GameRecord;open:()=>void}){
 const {homepageImage:src,name,id}=g.content
 if(src)return <ZoomImage {...(src.startsWith('/api/media/')?{src:src+'?size=preview'}:{})} original={src} alt={name+'首页图'} loading="lazy"/>
 const hash=Array.from(id).reduce((n,c)=>(n*31+c.charCodeAt(0))>>>0,0)
 const symbol=symbols.find(([pattern])=>pattern.test(name))?.[1]||['🎮','🎯','🧩','🎈','🎪','🎤','🎲','🎭','🪄'][hash%9]
 const hue=symbol==='🍉'?158:symbol==='🔢'?24:symbol==='💡'?245:hash%360
 return <button className="temp-art" style={{background:'linear-gradient(145deg,hsl('+hue+' 92% 94%),hsl('+((hue+23)%360)+' 86% 81%))'}} onClick={open} aria-label={name+'添加首页图'}>
 <svg aria-hidden="true" viewBox="0 0 220 220"><circle cx="110" cy="110" r="78"/><circle cx="110" cy="110" r="92"/><path d="M27 49h16m-8-8v16M181 155h20m-10-10v20M165 46l5 5-5 5-5-5zM46 168l6 6-6 6-6-6z"/></svg>
 <span aria-hidden="true">{symbol}</span><small>＋ 添加首页图</small></button>
}
export function Overview({data,pending}:{data:OperationsData;pending:number}){
 const {games,tasks}=data
 const count=(s:string)=>games.filter(g=>g.status===s).length
 const metrics=[
 ['游戏总数',games.length,'gamepad','games'],
 ['线上游戏',data.liveCount,'overview','releases'],
 ['待审核',pending,'reviews','reviews'],
 ['待发布',count('approved'),'send','reviews']
 ] as const
 const todo=[
 ['缺少首页图',games.filter(g=>matchesArt(g,'home')).length,'games?art=home','photo'],
 ['缺少详情图',games.filter(g=>matchesArt(g,'detail')).length,'games?art=detail','cards'],
 ['失败任务',tasks.filter(t=>t.status==='failed').length,'tasks?status=failed','alert']
 ] as const
 const recent=[...games].sort((a,b)=>b.updatedAt.localeCompare(a.updatedAt)).slice(0,5)
 const totals=[games.filter(g=>g.content.rules.some(x=>x.trim())).length,games.length-todo[0][1],games.length-todo[1][1]]
 const [hour]=useState(()=>new Date().getHours())
 return <div className="overview">
 <div className="welcome"><h1>{hour<6||hour>=18?'晚上':hour<12?'上午':'下午'}好，今天想创作什么？</h1>
 <div className="ov-actions"><button className="primary" onClick={()=>go('agent')}><Icon name="agent"/>AI 创作游戏</button><button onClick={()=>go('games?new=1')}><Icon name="plus"/>新增游戏</button></div></div>
 <div className="ov-metrics">{metrics.map(([title,n,icon,url])=><button key={title} onClick={()=>go(url)}><i><Icon name={icon} size={28}/></i><span>{title}</span><strong>{n}</strong></button>)}</div>
 <div className="ov-columns"><section><header><h2>内容完成度</h2></header>
 {['游戏规则','首页配图','详情配图'].map((title,i)=><div className="completion" key={title}><span>{title}</span><progress aria-label={title} value={totals[i]} max={games.length||1}/><small>{totals[i]}/{games.length}</small></div>)}</section>
 <section><header><h2>待处理</h2></header>{todo.map(([title,n,url,icon])=><button key={title} className="ov-row" onClick={()=>go(url)}><Icon name={icon}/><span>{title}</span><b>{n}</b><Icon name="chevron" size={14}/></button>)}</section></div>
 <section><header><h2>最近编辑</h2><a href="#games">查看全部 ↗</a></header><div className="ov-gallery">{recent.map(g=>{
 const open=()=>go('games?id='+encodeURIComponent(g.id))
 return <div key={g.id}><Cover g={g} open={open}/><button className="row-button" onClick={open}>{g.content.name}</button></div>})}</div></section>
 </div>
}

export function GameCard({g,open,players,status,art,review,check}:{check:React.ReactNode;g:GameRecord;open:()=>void;players:string;status:string;art:()=>void;review:()=>void}){
 const c=g.content
 const kind={'No Props':'无道具',Drinking:'酒桌向',Dice:'骰子类'}[c.type]||c.type
 return <article className="gc" onClick={e=>{if(!(e.target as Element).closest('button,dialog,input'))open()}}>
 <div className="gc-cover">{check}<Cover g={g} open={art}/><span className={'status-badge status-'+g.status}>{status}</span></div>
 <div className="gc-body"><button className="row-button" onClick={open}>{c.name}</button><small>{players} · {kind}{c.duration?' · '+c.duration:''}</small><footer><button onClick={open}>编辑</button><button onClick={art}>✧ 生图</button><button onClick={review}>审核</button></footer></div>
 </article>
}
