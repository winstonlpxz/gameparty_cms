import {independentRecords} from './config.mjs';
import { readFileSync, writeFileSync, renameSync, mkdirSync } from 'node:fs';
import { randomUUID } from 'node:crypto';
import path from 'node:path';
export class OperationError extends Error {constructor(message,status=400){super(message);this.status=status;}}
export const stepKinds=['text-fill','text-review','image-generate','image-review'];
export function validateGame(input) {
 if(!input||typeof input!=='object'||Array.isArray(input))throw new OperationError('游戏内容必须为对象。');
 const g=structuredClone(input);
 if(typeof g.id!=='string'||!/^[a-zA-Z0-9_-]{1,80}$/.test(g.id))throw new OperationError('游戏 ID 只能包含字母、数字、横线和下划线。');
 if(typeof g.name!=='string'||!g.name.trim()||g.name.length>100)throw new OperationError('请填写游戏名称，最多 100 字。');
 g.name=g.name.trim();
 if(!['2','3-4','5+'].includes(g.players)||!['No Props','Drinking','Dice'].includes(g.type))throw new OperationError('请选择有效的人数分组与游戏类型。');
 for(const k of ['rules','voiceScript','tags'])if(!Array.isArray(g[k])||g[k].some(x=>typeof x!=='string')||g[k].length>200)throw new OperationError(`${k} 必须为文本数组，最多 200 项。`);
 for(const k of ['playerMin','playerMax'])if(g[k]!=null&&(!Number.isInteger(g[k])||g[k]<1||g[k]>1000))throw new OperationError('游戏人数应为 1–1000 的整数。');
 if(g.playerMin!=null&&g.playerMax!=null&&g.playerMin>g.playerMax)throw new OperationError('人数上限不能小于下限。');
 for(const k of ['cardDescription','duration','detailIntro','badge','startButtonLabel','gameTools','softRules','homepageImage','detailImage'])if(g[k]!=null&&typeof g[k]!=='string')throw new OperationError(`${k} 必须为文本。`);
 for(const k of ['tips','preparation'])if(g[k]!=null&&(!Array.isArray(g[k])||g[k].some(x=>typeof x!=='string')))throw new OperationError(`${k} 必须为文本数组。`);
 for(const k of ['homepageImage','detailImage'])if(g[k]&&!/^\/api\/media\/[a-f0-9-]+\.png$/.test(g[k])&&!/^https:\/\//.test(g[k]))throw new OperationError('图片地址必须为 HTTPS 或本站生成图片。');
 if(Buffer.byteLength(JSON.stringify(g))>100000)throw new OperationError('单个游戏内容过大。');
 const allowed=['id','name','players','playerMin','playerMax','type','tags','rules','voiceScript','cardDescription','duration','detailIntro','badge','preparation','startButtonLabel','gameTools','softRules','tips','homepageImage','detailImage'];
 return Object.fromEntries(allowed.filter(k=>g[k]!=null).map(k=>[k,g[k]]));
}
const now=()=>new Date().toISOString();
export function createOperations(dir,{roles,getConfig,execute,publicOrigin='http://127.0.0.1:5173',seed=[]}) {
 mkdirSync(dir,{recursive:true});const file=path.join(dir,'operations.json');
 let state;
 try{state=JSON.parse(readFileSync(file,'utf8'));}catch(e){if(e.code!=='ENOENT')throw e;state={schemaVersion:1,games:seed.map(content=>({id:content.id,content:validateGame(content),revision:1,status:'published',updatedAt:now(),source:'App 内置目录',approvedTaskId:null})),tasks:[],releases:[]};}
 state=independentRecords(state);
 function persist(){const temp=file+'.tmp';writeFileSync(temp,JSON.stringify(state),{mode:0o600});renameSync(temp,file);}
 function commit(fn){const previous=structuredClone(state);try{const result=fn();persist();return structuredClone(result);}catch(e){state=previous;throw e;}}
 for(const t of state.tasks)if(['queued','running'].includes(t.status)){t.status='failed';t.error='服务已重启，任务中断。请检查后重试。';for(const s of t.steps)if(s.status==='running')s.status='failed';const g=state.games.find(g=>g.id===t.gameId);if(g&&!t.image)g.status='failed';}
 if(seed.length&&!state.releases.length&&!state.tasks.length){state.releases.push({id:randomUUID(),version:1,createdAt:now(),note:'迁移 App 当前内置目录',gameIds:seed.map(g=>g.id),changes:[],catalog:{schemaVersion:1,version:1,publishedAt:now(),games:seed.map(validateGame)}});}
 persist();let working=false;
 function game(id){const g=state.games.find(x=>x.id===id);if(!g)throw new OperationError('游戏不存在。',404);return g;}
 function task(id){const t=state.tasks.find(x=>x.id===id);if(!t)throw new OperationError('任务不存在。',404);return t;}
 function idle(g){if(state.tasks.some(t=>t.gameId===g.id&&['queued','running'].includes(t.status)))throw new OperationError('该游戏已有运行中的任务。',409);}
 function version(g,revision){if(g.revision!==revision)throw new OperationError('游戏已更新，请重新载入。',409);}
 function remember(g){
  state.versions??=[]
  state.versions.unshift({id:g.id,revision:g.revision,updatedAt:g.updatedAt,content:structuredClone(g.content)})
  let n=0
  state.versions=state.versions.filter(v=>v.id!==g.id||++n<=30)
 }
 function publishable(c){if(!c.rules.length||c.rules.some(x=>!x.trim()))throw new OperationError('发布前请补全核心玩法。');}
 function imagePlan({gameId,revision,target,extra='',audit=false,content,selection}){
  const g=game(gameId);version(g,revision)
  if(!['homepageImage','detailImage'].includes(target)||typeof extra!=='string'||extra.length>1000||typeof audit!=='boolean')throw new OperationError('图片参数无效。')
  const input=validateGame({...content,id:g.id})
  const config=getConfig(),rule=config.rules.find(r=>r.id==='image-generate')
  if(!rule?.enabled||!rule.content.trim())throw new OperationError('请先启用并填写图片生成规则。')
  if(audit&&!config.rules.some(r=>r.id==='image-review'&&r.enabled))throw new OperationError('请先启用图片审核规则。')
  const purpose=target==='homepageImage'?'首页封面示意图，突出游戏主题和核心互动。':'详情页插画，准确表现玩法、人数、道具与关键动作。'
  const context={...input};delete context.homepageImage;delete context.detailImage
  const cast=roles?.get().revision?roles.choose(input,selection):null
  const prompt=[rule.content,cast?.description,'本次仅生成一张'+purpose,'游戏资料：'+JSON.stringify(context),extra.trim()&&'补充要求（以图片生成规则为准）：'+extra.trim()].filter(Boolean).join('\n\n')
  return {cast,input,target,extra,audit,prompt,revision:config.revision}
 }
 function newTask(g,kind,previous,image=previous?.image){
  const config=previous&&!execute.preflight?{revision:previous.configRevision,rules:structuredClone(previous.rules),model:structuredClone(previous.model)}:structuredClone(getConfig());const provider=previous&&!execute.preflight?structuredClone(previous.provider):execute.settings();
  const t={id:randomUUID(),gameId:g.id,gameName:g.content.name,kind,status:kind==='manual'?'succeeded':'queued',review:kind==='manual'?'pending':null,createdAt:now(),updatedAt:now(),gameRevision:g.revision,input:structuredClone(g.content),candidate:structuredClone(previous?.candidate||g.content),configRevision:config.revision,rules:config.rules,provider,model:config.model,steps:kind==='manual'?[]:(kind==='pipeline'?stepKinds:kind==='text-pipeline'?stepKinds.slice(0,2):[kind]).map(id=>{const old=previous?.steps.find(s=>s.id===id);return old?.status==='succeeded'?structuredClone(old):{id,status:'pending',attempt:0};}),retryOf:previous?.id||null,error:null,reviewNote:'',events:[{at:now(),message:previous?'从失败步骤重试':'任务已创建'}]};
  if(t.steps.some(s=>s.id.startsWith('image-'))&&roles){
   const source=kind==='image-review'&&g.content.homepageImage&&state.tasks.find(x=>x.cast&&x.gameId===g.id&&x.steps.some(s=>s.id==='image-generate'&&s.status==='succeeded')&&x.candidate.homepageImage===g.content.homepageImage&&x.image?.target!=='detailImage')
   t.cast=previous?.cast||image?.cast||source?.cast||roles.choose(g.content)
  }
  if(previous?.steps.some(s=>s.id==='image-generate'&&s.status==='succeeded')){
   t.provider.imageModel=previous.provider.imageModel
   t.provider.seedream=previous.provider.seedream
  }
  if(image?.audit)t.steps.push({id:'image-review',status:'pending',attempt:0})
  execute.preflight?.(t.steps.filter(s=>s.status!=='succeeded').map(s=>s.id))
  state.tasks.unshift(t);
  if(image){
   t.image=image;t.input=image.input;t.gameName=image.input.name
   if(!previous){
    t.candidate=structuredClone(image.input)

   }
   return t
  }
  g.status=kind==='manual'?'awaiting_review':'processing';g.updatedAt=now();return t;
 }
 async function drain(){if(working)return;working=true;try{let t;while((t=state.tasks.findLast(x=>x.status==='queued'))){
  commit(()=>{t.status='running';t.updatedAt=now();});
  try{
   for(const stepId of t.steps.map(s=>s.id)){t=task(t.id);let step=t.steps.find(s=>s.id===stepId);if(step.status==='succeeded')continue;
    const rule=t.rules.find(r=>r.id===step.id);if(!rule?.enabled)throw new OperationError(`规则“${step.id}”未启用，请启用后创建新任务。`);
    commit(()=>{step.status='running';step.attempt++;step.startedAt=now();t.events.push({at:now(),message:`开始 ${rule.title}`});});
    const result=await execute.run({step:step.id,input:structuredClone(t.candidate),rule:rule.content,provider:t.provider,model:t.model,target:t.image?.target,prompt:t.image?.prompt,cast:t.cast,onProgress:message=>commit(()=>{const job=task(t.id);job.events.push({at:now(),message});job.updatedAt=now()})});
    t=task(t.id);step=t.steps.find(s=>s.id===stepId);
    commit(()=>{step.output=result.output;step.usage=result.usage||null;step.finishedAt=now();step.status='succeeded';if(result.candidate)t.candidate=validateGame({...result.candidate,id:t.input.id});
     if(result.approved===false)step.status='failed';
     t.updatedAt=now();});
    if(result.approved===false)throw new OperationError('自动审核未通过，请查看审核结果。');
   }
   commit(()=>{const g=game(t.gameId);version(g,t.gameRevision);t.status='succeeded';if(t.image){t.updatedAt=now();t.events.push({at:now(),message:'图片已生成，等待选择'});return}t.review='pending';t.updatedAt=now();g.status='awaiting_review';g.updatedAt=now();t.events.push({at:now(),message:'等待人工审核'});});
  }catch(e){t=task(t.id);commit(()=>{t.status='failed';t.error=e.message;t.updatedAt=now();const s=t.steps.find(x=>x.status==='running');if(s){s.status='failed';s.error=e.message;s.finishedAt=now();}if(!t.image)game(t.gameId).status='failed';t.events.push({at:now(),message:e.message});});}
 }}finally{working=false;}}
 return {
  cancel(id){return commit(()=>{const t=task(id);if(!t.image||t.status!=='queued')throw new OperationError('只能取消排队中的配图任务',409);t.status='cancelled';t.updatedAt=now();t.events.push({at:now(),message:'已取消'});return t})},
  snapshot(){return structuredClone({liveCount:state.releases[0]?.catalog.games.length??0,games:state.games,tasks:state.tasks,releases:state.releases.map(({catalog:_catalog,...r})=>r)});},
  create(input){return commit(()=>{const content=validateGame(input);if(state.games.some(x=>x.id===content.id||x.content.name===content.name))throw new OperationError('游戏 ID 或名称已存在。',409);const g={id:content.id,content,revision:1,status:'draft',updatedAt:now(),source:'后台新增',approvedTaskId:null};state.games.unshift(g);return g;});},
  update(id,input,revision){return commit(()=>{const g=game(id);version(g,revision);idle(g);const content=validateGame({...input,id});if(state.games.some(x=>x.id!==id&&x.content.name===content.name))throw new OperationError('游戏名称已存在。',409);remember(g);g.content=content;g.revision++;g.status='draft';g.approvedTaskId=null;g.updatedAt=now();return g;});},
  import(items){if(!Array.isArray(items)||!items.length||items.length>2000)throw new OperationError('请导入 1–2000 个游戏。');return commit(()=>{const ids=new Set(state.games.map(g=>g.id)),names=new Set(state.games.map(g=>g.content.name));const games=items.map(validateGame);for(const g of games){if(ids.has(g.id)||names.has(g.name))throw new OperationError(`游戏重复：${g.name}。导入不会覆盖现有内容。`,409);ids.add(g.id);names.add(g.name);}for(const content of games)state.games.push({id:content.id,content,revision:1,status:'draft',updatedAt:now(),source:'JSON 导入',approvedTaskId:null});return {count:games.length};});},
  versions(id){
   const g=game(id)
   return structuredClone([{id,revision:g.revision,updatedAt:g.updatedAt,content:g.content},...(state.versions||[]).filter(v=>v.id===id)])
  },
  favorite(id,value){
   return commit(()=>{const t=task(id);if(typeof value!=='boolean'||!t.steps.some(s=>s.id==='image-generate'&&s.status==='succeeded'))throw new OperationError('请选择已生成的图片。');t.favorite=value;return {favorite:value}})
  },
  batch({items,kind,count=1,target='homepageImage',audit=false,selection,extra='',size='',configRevision,castRevision,prompt}){
   if(!Array.isArray(items)||!items.length||items.length>30||new Set(items.map(x=>x.gameId)).size!==items.length)throw new OperationError('请选择 1–30 款不同的游戏。')
   if(!['image-generate','text-review','image-review','manual'].includes(kind)||![1,2,4].includes(count)||count>1&&(items.length!==1||kind!=='image-generate'))throw new OperationError('不支持的批量操作。')
   const config=getConfig()
   if(kind!=='manual'&&!config.rules.some(r=>r.id===kind&&r.enabled))throw new OperationError('请先启用对应规则。')
   const plans=items.map(({gameId,revision})=>{
    const g=game(gameId);version(g,revision);idle(g)
    if(kind==='image-review'&&!g.content.homepageImage)throw new OperationError(g.content.name+' 缺少首页图。')
    if(kind!=='image-generate')return {g}
    const plan=imagePlan({gameId,revision,content:g.content,target,audit,selection,extra})
    if((prompt!==undefined&&prompt!==plan.prompt)||(configRevision!==undefined&&configRevision!==plan.revision)||(castRevision!==undefined&&castRevision!==plan.cast?.revision))throw new OperationError('配置已变化，请刷新后重试。',409)
    return {g,plan}
   })
   const batchId=randomUUID()
   const result=commit(()=>{
    const ids=[]
    for(const {g,plan} of plans)for(let n=0;n<count;n++){
     const t=newTask(g,kind,null,plan)
     if(size){
      if(!plan||!t.provider.seedream||!['1K','1.5K','2K','1872x2080',t.provider.seedream.size].includes(size))throw new OperationError('不支持该图片尺寸。')
      t.provider.seedream.size=size
     }
     t.batchId=batchId;ids.push(t.id)
    }
    return {batchId,ids}
   })
   void drain();return result
  },
  imagePlan,
  generate(b){
   const plan=imagePlan(b),g=game(b.gameId);idle(g)
   if((plan.cast&&b.castRevision!==plan.cast.revision)||b.prompt!==plan.prompt||b.configRevision!==plan.revision)throw new OperationError('规则或内容已变更，请重新打开生成窗口。',409)
   const result=commit(()=>newTask(g,'image-generate',null,plan));void drain();return result
  },
  start(id,kind,revision){if(!['manual','pipeline','text-pipeline',...stepKinds].includes(kind))throw new OperationError('不支持的任务类型。');const t=commit(()=>{const g=game(id);version(g,revision);idle(g);return newTask(g,kind);});void drain();return t;},
  retry(id){const t=commit(()=>{const previous=task(id),g=game(previous.gameId);if(previous.status!=='failed')throw new OperationError('仅失败任务可重试。',409);version(g,previous.gameRevision);idle(g);return newTask(g,previous.kind,previous);});void drain();return t;},
  review(id,decision,note=''){if(typeof note!=='string'||note.length>3000)throw new OperationError('审核意见格式不正确。');return commit(()=>{const t=task(id),g=game(t.gameId);version(g,t.gameRevision);idle(g);if(t.status!=='succeeded'||t.review!=='pending')throw new OperationError('此任务不在待审核状态。',409);if(!['approve','reject'].includes(decision))throw new OperationError('无效审核动作。');if(decision==='reject'&&(!note.trim()||note.length>3000))throw new OperationError('退回时请填写修改意见。');if(decision==='approve'){publishable(t.candidate);remember(g);g.content=validateGame(t.candidate);g.revision++;g.status='approved';g.approvedTaskId=t.id;t.review='approved';}else{g.status='needs_changes';t.review='rejected';}t.reviewNote=note.slice(0,3000);t.reviewedAt=now();t.updatedAt=now();g.updatedAt=now();return t;});},
  publish(ids,revisions,note=''){if(!Array.isArray(ids)||!ids.length||new Set(ids).size!==ids.length)throw new OperationError('请选择要发布的游戏。');return commit(()=>{const selected=ids.map(id=>{const g=game(id);version(g,revisions?.[id]);idle(g);if(g.status!=='approved'||!g.approvedTaskId)throw new OperationError(`${g.content.name} 尚未通过人工审核。`,409);publishable(g.content);return g;});const previous=state.releases[0];const catalog=new Map((previous?.catalog.games||[]).map(g=>[g.id,g]));for(const g of selected)catalog.set(g.id,publicGame(g.content));const release={id:randomUUID(),version:(previous?.version||0)+1,createdAt:now(),note:String(note).slice(0,3000),gameIds:ids,changes:selected.map(g=>({id:g.id,revision:g.revision,taskId:g.approvedTaskId,content:structuredClone(g.content)}))};release.catalog={schemaVersion:1,version:release.version,publishedAt:release.createdAt,games:[...catalog.values()]};state.releases.unshift(release);for(const g of selected){g.status='published';g.publishedAt=now();}return {...release,catalog:release.catalog};});},
  catalog(){if(!state.releases.length)throw new OperationError('尚无已发布目录。',404);return structuredClone(state.releases[0].catalog);},
  release(id){const r=state.releases.find(r=>r.id===id);if(!r)throw new OperationError('发布记录不存在。',404);return structuredClone(r.catalog);},
  publicMedia(name){return state.releases.some(r=>JSON.stringify(r.catalog).includes('/catalog/media/'+name));},
 };
 function publicGame(content){const g=structuredClone(content);for(const k of ['homepageImage','detailImage'])if(g[k]?.startsWith('/api/media/'))g[k]=publicOrigin+'/catalog/media/'+g[k].split('/').pop();return g;}
}
