import Select from './components/SelectControl'
import ZoomImage from './components/ZoomImage'
import { useState, useEffect, useRef } from "react";
import { api } from "./api";
import type { GameContent } from "./operations-types";
import Icon from "./Icon";
import "./Studio.css";
type Result = {
  id: string;
  model: string;
  stage: string;
  done: boolean;
  error?: string;
  games?: GameContent[];
  ms?: number;
  tokens?: number;
  reviewTokens?: number;
  review?: { approved: boolean; notes: string[] };
  adopted?: boolean;
  art?:Record<string,string>;
};
type Job = {
  id: string;
  date: number;
  lab: boolean;
  prompt: string;
  parent?: string;
  count: number;
  revision: number;
  reviewModel: string;
  results: Result[];
};
type ArtProgress={status:string;steps:string[];error?:string;url?:string;roles?:string[]}
function Timeline({labels,states}:{labels:string[];states:string[]}){
 return <ol className="stage-line">{labels.map((text,i)=><li key={text} data-state={states[i]}><span>{({succeeded:'✓',running:'•',failed:'×'} as Record<string,string>)[states[i]]||i+1}</span>{text}</li>)}</ol>
}
import {Progress} from './Progress'
type Data = {activeTasks?:import('./operations-types').TaskRecord[];autoAudit?:boolean;
  art?:Record<string,ArtProgress>;
  jobs: Job[];
  models: string[];
  defaultModel: string;
  ready: boolean;
};
export default function Studio({ lab, csrf }: { lab: boolean; csrf: string }) {
  const [data, set] = useState<Data>(),
    [id, select] = useState(""),
    [prompt, write] = useState(""),
    [models, pick] = useState<string[]>([]),
    [base, follow] = useState(""),
    [busy, lock] = useState(false),
    [error, warn] = useState(""),
    [blind, hide] = useState(false);
  const [model,modelChange]=useState('')
  const input = useRef<HTMLTextAreaElement>(null),
    version = useRef(0);
  useEffect(() => {
    let live = true,
      timer: number;
    async function poll() {
      const v = ++version.current;
      let delay = 4000;
      try {
        const d = await api<Data>("/api/studio");
        if (live && v === version.current) {
          set(d);
          if (d.jobs.some((j) => j.results.some((r) => !r.done))) delay = 1000;
        }
      } catch {
        if (live) warn("进度同步失败，正在重连");
      }
      if (live && v===version.current) timer = window.setTimeout(poll, delay);
    }
    void poll();
    const wake=()=>{clearTimeout(timer);void poll()};window.addEventListener("gp-refresh",wake)
    return () => {
      window.removeEventListener("gp-refresh",wake)
      live = false;
      clearTimeout(timer);
    };
  }, []);
  const jobs = data?.jobs.filter((j) => j.lab === lab) || [],
    job = jobs.find((j) => j.id === id);
  function open(next: string) {
    select(next);
    follow("");
    warn("");
    write("");
    window.scrollTo(0, 0);
  }
  async function command(action: string, result?: string,gameId?:string) {
    lock(true);
    warn("");
    try {
      const j = await api<Job>(
        "/api/studio",
        "POST",
        { action, id, result, prompt, lab, models,gameId,model },
        csrf,
      );
      version.current++;window.dispatchEvent(new Event("gp-refresh"));
      set(
        (d) => d && { ...d, jobs: [j, ...d.jobs.filter((x) => x.id !== j.id)] },
      );
      if (action === "start") {open(j.id);if(!lab)requestAnimationFrame(()=>window.scrollTo(0,document.body.scrollHeight))}
    } catch (e) {
      warn(e instanceof Error ? e.message : "请求失败");
    } finally {
      lock(false);
    }
  }
  const running = job?.results.some((r) => !r.done);
  if(!lab){
    const thread:Job[]=[]
    let cursor=job
    while(cursor&&!thread.includes(cursor)){thread.unshift(cursor);const parent:string|undefined=cursor.parent;cursor=jobs.find(x=>x.id===parent)}
    return <div className="agent-space">
    <aside className="phase-box">
     <button className="primary" onClick={()=>open("")}>＋ 新建对话</button>
     {jobs.map(j=><button key={j.id} aria-pressed={id===j.id} onClick={()=>{open(j.id);if(j.results[0]?.games)follow(j.results[0].id)}}><span>{j.prompt}</span><small>{new Date(j.date).toLocaleDateString()} · {j.results.some(r=>!r.done)?'进行中':j.results.some(r=>r.error)?'异常':'已完成'}</small></button>)}
    </aside>
    <div className="agent-main">
    {!job&&<section className="agent-welcome"><div className="agent-logo"><Icon name="agent" size={32}/></div><h2>今天想设计什么游戏？</h2>
     <div className="phase-actions">{[['破冰游戏','为 6 位刚认识的朋友设计一个无道具破冰游戏，5 分钟内玩完。'],['双人对战','策划 3 个双人猜词游戏。'],['骰子挑战','用一颗骰子设计轻松有趣的多人游戏。']].map(([name,v])=><button key={name} onClick={()=>{write(v);input.current?.focus()}}>{name}</button>)}<a href="#art">图片创作 ↗</a></div></section>}
    {thread.map(j=><div key={j.id} className="agent-turn"><p className="bubble">{j.prompt}</p>
     {j.results.map(r=><article key={r.id} className="phase-box">
      <small>✧ {r.model} · 规则 v{j.revision}</small>
      <Timeline labels={['生成玩法','规则审核','存入草稿']} states={[r.games?'succeeded':r.error?'failed':r.stage==='排队中'?'pending':'running',r.review?.approved?'succeeded':r.review||r.error&&r.games?'failed':r.games?'running':'pending',r.adopted?'succeeded':'pending']}/>
      {r.error&&<p role="alert">{r.error}</p>}
      {!r.done&&j.id===id&&<button disabled={busy} onClick={()=>void command('cancel')}>取消任务</button>}
      {r.games?.map(g=>{
       const art=data?.art?.[r.art?.[g.id]||'']
       return <section key={g.id} className="agent-game">
        <h3>{g.name}</h3><small>{g.players} 人　{g.duration}</small>
        <p>{g.cardDescription}</p><ol>{g.rules.map((x,i)=><li key={i}>{x}</li>)}</ol>
        {art&&<><Timeline labels={['主角团选角','生成插画','图片审核'].slice(0,art.steps.length+1)} states={['succeeded',...art.steps]}/><small>{art.roles?.join(' · ')}</small>
        {data?.activeTasks?.filter(t=>t.id===r.art?.[g.id]).map(t=><Progress key={t.id} t={t} tasks={data.activeTasks||[]} csrf={csrf}/>)}
        {art.url&&<ZoomImage src={art.url+'?size=preview'} original={art.url} alt={g.name+'候选图'}/>}
        {art.error&&<p role="alert">{art.error}</p>}</>}
        {r.adopted&&<div className="phase-actions">
         {!r.art?.[g.id]&&j.id===id&&<button disabled={busy} onClick={()=>{if(confirm('生成一张首页图'+(data?.autoAudit?'并逐角色审核':'（不自动审核）')+'，按模型服务商计费，继续吗？'))void command('illustrate',r.id,g.id)}}>✧ 自动配图</button>}
         <a href={'#art?id='+g.id}>{art?'查看与采用图片':'图片工作室'} ↗</a><a href={'#games?id='+g.id}>编辑草稿 ↗</a></div>}
       </section>
      })}
      {r.review?.notes.map((x,i)=><p key={i}>{x}</p>)}
      {j.id===id&&r.done&&<div className="phase-actions">
       {r.review?.approved&&!r.adopted&&<button className="primary" disabled={busy} onClick={()=>void command('adopt',r.id)}>采用为草稿</button>}
       {r.games&&<button onClick={()=>{follow(r.id);input.current?.focus()}}>继续修改</button>}
       {r.error&&<button onClick={()=>write(j.prompt)}>载入原需求</button>}
      </div>}
     </article>)}</div>)}
    <form className="phase-box composer" onSubmit={e=>{e.preventDefault();if(!busy&&!running&&prompt.trim()&&data?.ready)void command('start',base||undefined)}}>
     {error&&<p role="alert">{error}</p>}
     {base&&<button type="button" onClick={()=>follow('')}>引用上轮方案 ×</button>}
     <textarea ref={input} rows={3} maxLength={3000} aria-label="策划需求" value={prompt} onChange={e=>write(e.target.value)} onKeyDown={e=>{if(e.key==='Enter'&&!e.nativeEvent.isComposing&&(e.metaKey||e.ctrlKey))e.currentTarget.form?.requestSubmit()}} placeholder={base?'描述需要调整的地方…':'输入游戏创意、场景或人数…'}/>
     <div className="phase-actions">{data&&<Select label="策划模型" value={model||data.defaultModel} onValueChange={modelChange} options={data.models.map(m=>({value:m,label:m}))}/>}<small>{data&&!data.ready?'请先配置 API Key':'生成和审核按服务商计费'}</small><button className="primary" disabled={busy||running||!data?.ready||!prompt.trim()}>{base?'发送修改':'开始策划'} ↑</button></div>
    </form></div></div>
  }
  return (
    <div className="studio">
      <section>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void command("start", base || undefined);
          }}
        >
          <h2>
            <Icon name={lab ? "lab" : "agent"} size={22} />
            {lab
              ? "用同一份需求比较模型"
              : base
                ? "继续修改这份方案"
                : "今天想策划什么游戏？"}
          </h2>
          <textarea
            ref={input}
            aria-label="策划需求"
            maxLength={3000}
            required
            value={prompt}
            onChange={(e) => write(e.target.value)}
            placeholder={
              base
                ? "例如，保留玩法，增加无人举手时的接棒规则"
                : "为 6 位刚认识的朋友设计一个破冰游戏，5 分钟内玩完，不用道具。"
            }
          />
          {lab && (
            <div className="picks">
              {data?.models.map((m) => (
                <button
                  type="button"
                  key={m}
                  aria-pressed={models.includes(m)}
                  onClick={() =>
                    pick(
                      models.includes(m)
                        ? models.filter((x) => x !== m)
                        : [...models, m],
                    )
                  }
                  disabled={models.length >= 4 && !models.includes(m)}
                >
                  {m}
                </button>
              ))}
            </div>
          )}
          <div className="studio-actions">
            <small>
              {data && !data.ready
                ? "请先在模型配置中填写 API Key"
                : lab
                  ? "选择 2–4 个模型"
                  : data?.defaultModel}
              　每个方案组调用生成和审核模型
            </small>
            {base && (
              <button type="button" onClick={() => follow("")}>
                取消引用
              </button>
            )}
            <button
              className="primary"
              disabled={
                busy ||
                !data?.ready ||
                !prompt.trim() ||
                (lab && models.length < 2)
              }
            >
              {lab ? "开始对比" : base ? "发送修改" : "开始策划"} ↑
            </button>
          </div>
        </form>
        <div role="alert">{error}</div>
        {!job && (
          <div className="picks">
            {[
              "为 6 人聚会设计一个无道具破冰游戏",
              "策划 3 个适合双人的猜词游戏",
              "设计一个 5 分钟骰子游戏",
            ].map((v) => (
              <button
                key={v}
                onClick={() => {
                  write(v);
                  input.current?.focus();
                }}
              >
                {v}
              </button>
            ))}
          </div>
        )}
        {job && (
          <>
            <div className="studio-actions">
              <h3>{job.prompt}</h3>
              {job.parent && jobs.some((j) => j.id === job.parent) && (
                <button onClick={() => open(job.parent!)}>上轮方案</button>
              )}
              {lab && (
                <button onClick={() => hide(!blind)}>
                  {blind ? "显示模型" : "隐藏模型"}
                </button>
              )}
              {running && (
                <button disabled={busy} onClick={() => void command("cancel")}>
                  取消任务
                </button>
              )}
            </div>
            <small>
              已读取 {job.count} 个游戏名称　规则 v{job.revision}　审核模型{" "}
              {job.reviewModel}
            </small>
            <div className="plans">
              {job.results.map((r, i) => (
                <article key={r.id}>
                  <h3>{blind ? "方案 " + (i + 1) : r.model}</h3>
                  <p role="status">
                    {r.error || r.stage}{" "}
                    {r.review &&
                      (r.review.approved ? " · 审核通过" : " · 需修改")}
                  </p>
                  {!r.done && (
                    <progress
                      aria-label="执行阶段"
                      max={3}
                      value={r.games ? 2 : r.stage === "排队中" ? 0 : 1}
                    />
                  )}
                  {r.ms != null && (
                    <small>
                      生成 {(r.ms / 1000).toFixed(1)} 秒　生成 / 审核 Token　
                      {r.tokens ?? "—"} / {r.reviewTokens ?? "—"}
                    </small>
                  )}
                  {r.games?.map((g) => (
                    <section key={g.id}>
                      <h2>{g.name}</h2>
                      {r.adopted&&!r.art?.[g.id]&&<button disabled={busy} onClick={()=>{if(confirm('按玩法自动选角，生成一张首页图'+(data?.autoAudit?'并逐角色审核':'（不自动审核）')+'，按服务商计费。'))void command('illustrate',r.id,g.id)}}>✧ 主角团自动配图</button>}
                      {r.adopted&&<button onClick={()=>{sessionStorage.setItem('agent-game',g.id);window.location.hash='games'}}>{r.art?.[g.id]?"查看配图 →":"手动配图 →"}</button>}
                      <small>
                        {g.players} 人　{g.duration}
                      </small>
                      <p>{g.cardDescription}</p>
                      <ol>
                        {g.rules.map((x, k) => (
                          <li key={k}>{x}</li>
                        ))}
                      </ol>
                    </section>
                  ))}
                  {r.review?.notes.map((x, k) => (
                    <p key={k}>{x}</p>
                  ))}
                  <div className="studio-actions">
                    {r.games && r.done && (
                      <button
                        onClick={() => {
                          follow(r.id);
                          input.current?.focus();
                          input.current?.scrollIntoView({ block: "center" });
                        }}
                      >
                        {base === r.id ? "已引用" : "继续修改"}
                      </button>
                    )}
                    {r.review?.approved && (
                      <button
                        className="primary"
                        disabled={busy || r.adopted}
                        onClick={() => void command("adopt", r.id)}
                      >
                        {r.adopted ? "已存入游戏列表" : "采用为草稿"}
                      </button>
                    )}
                    {r.error && (
                      <button
                        onClick={() => {
                          write(job.prompt);
                          pick(job.results.map((x) => x.model));
                          input.current?.focus();
                        }}
                      >
                        载入原需求
                      </button>
                    )}
                  </div>
                </article>
              ))}
            </div>
          </>
        )}
      </section>
      <aside>
        <div className="studio-actions">
          <h3>最近任务</h3>
          <button onClick={() => open("")}>＋ 新建</button>
        </div>
        {!jobs.length && <small>暂无任务</small>}
        {jobs.map((j) => (
          <button
            disabled={busy}
            aria-pressed={id === j.id}
            key={j.id}
            onClick={() => open(j.id)}
          >
            {j.prompt}
            <small>
              {new Date(j.date).toLocaleString("zh-CN")}　
              {j.results.some((r) => !r.done)
                ? "进行中"
                : j.results.some((r) => r.error)
                  ? "有异常"
                  : "已结束"}
            </small>
          </button>
        ))}
      </aside>
    </div>
  );
}
