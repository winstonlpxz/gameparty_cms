import {thumbnail} from './thumbnail.mjs';
import { watch,readFileSync, mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import {randomUUID} from 'node:crypto';
import { OperationError } from './operations.mjs';
export function operationsApi({roles,studio,ops,provider,dataDir,json}) {
 let testing=false;
 const media=(res,name,size=null)=>{if(!/^[a-f0-9-]+\.png$/.test(name))throw new OperationError('图片不存在。',404);let bytes;try{bytes=size==="thumb"||size==="preview"?thumbnail(dataDir,name,size==="preview"?512:96):readFileSync(path.join(dataDir,'media',name));}catch{throw new OperationError('图片不存在。',404);}res.writeHead(200,{'Content-Type':'image/png','X-Content-Type-Options':'nosniff','Cache-Control':'private, max-age=300'});res.end(bytes);};
 async function body(req){if(!req.headers['content-type']?.startsWith('application/json'))throw new OperationError('请求必须为 JSON。',415);let raw='';for await(const c of req){raw+=c;if(Buffer.byteLength(raw)>2_000_000)throw new OperationError('数据不能超过 2 MB。',413);}try{return JSON.parse(raw);}catch{throw new OperationError('JSON 格式不正确。');}}
 return {
  public(req,res,url){if(!url.pathname.startsWith('/catalog/'))return false;if(req.method!=='GET')throw new OperationError('不支持的请求方式。',405);if(url.pathname==='/catalog/current.json'){const catalog=ops.catalog();json(res,200,catalog);return true;}if(url.pathname.startsWith('/catalog/media/')){const name=url.pathname.split('/').pop();if(!ops.publicMedia(name))throw new OperationError('图片未发布。',404);media(res,name);return true;}throw new OperationError('目录不存在。',404);},
  async private(req,res,url,csrf){
   const p=url.pathname;if(!/^\/api\/(studio|operations|games|tasks|releases|provider|media|images|roles)(\/|$)/.test(p))return false;
   if(!['GET','POST','PUT'].includes(req.method))throw new OperationError('不支持的请求方式。',405);
   if(req.method!=='GET'&&req.headers['x-csrf-token']!==csrf)throw new OperationError('会话已更新，请刷新后重试。',403);
   if(p==='/api/tasks/events'&&req.method==='GET'){
    res.writeHead(200,{'Content-Type':'text/event-stream','Cache-Control':'no-cache','X-Accel-Buffering':'no'})
    res.write('retry: 3000\n\n')
    let pending
    const watcher=watch(dataDir,(_,name)=>{if(name==='operations.json'){clearTimeout(pending);pending=setTimeout(()=>res.write('data: tasks\n\n'),90)}})
    const timer=setTimeout(()=>res.end(),55000)
    res.on('close',()=>{watcher.close();clearTimeout(timer);clearTimeout(pending)})
    return true
   }
   if(p==='/api/provider'&&req.method==='GET'){json(res,200,provider.list());return true}
   if(p==='/api/provider/test'&&req.method==='POST'){
    const {rule,gameId,sample,target='homepageImage'}=await body(req),started=Date.now()
    const game=ops.snapshot().games.find(g=>g.id===gameId)
    if(!game||!['homepageImage','detailImage'].includes(target)||!['image-generate','image-review','text-fill','text-review'].includes(rule?.id)||!rule.content?.trim())throw new OperationError('请检查测试游戏和规则')
    if(testing)throw new OperationError('已有测试进行中')
    const stream=req.headers.accept==='application/x-ndjson'
    const send=obj=>{if(stream&&!res.destroyed)res.write(JSON.stringify(obj)+'\n')}
    if(stream)res.writeHead(200,{'Content-Type':'application/x-ndjson','Cache-Control':'no-store','X-Accel-Buffering':'no'})
    testing=true
    const heartbeat=stream?setInterval(()=>send({ping:true}),12000):null
    try{
     send({stage:'准备测试数据'})
     if(sample&&rule.id==='image-review')game.content[target]=roles.media(sample)
     const s=provider.clean(rule.id,rule.runtime),p=provider.settings()
     p.steps[rule.id]=s
     if(rule.id==='image-generate')Object.assign(p,{imageModel:s.model,imageBaseUrl:provider.list().find(c=>c.id===s.connection)?.url,seedream:{size:s.size,background:s.background,watermark:s.watermark,response_format:s.response_format,output_format:'png',stream:false}})
     const cast=rule.id.startsWith('image-')&&roles.get().revision?roles.choose(game.content):null
     const result=await provider.run({onProgress:stage=>send({stage}),step:rule.id,provider:p,rule:rule.content,input:game.content,target,cast,prompt:[rule.content,cast?.description,target==='homepageImage'?'首页封面':'详情插画',JSON.stringify(game.content)].join('\n')})
     const report={ms:Date.now()-started,output:result.output,usage:result.usage}
     if(stream){send({report});res.end()}else json(res,200,report)
     return true
    }catch(e){if(!stream)throw e;send({error:e instanceof OperationError?e.message:'测试失败，请检查输入图片与配置'});res.end();return true}
    finally{clearInterval(heartbeat);testing=false}
   }
   if(p==='/api/roles'&&req.method==='GET'){json(res,200,roles.get());return true}
   if(p==='/api/roles'&&req.method==='PUT'){json(res,200,roles.save(await body(req)));return true}
   if(p==='/api/roles/identify'&&req.method==='POST'){
    const b=await body(req);json(res,200,await provider.identify(roles.media(b.sheet)));return true
   }
   if(p==='/api/studio'&&req.method==='GET'){json(res,200,studio.list());return true;}
   if(p==='/api/studio'&&req.method==='POST'){json(res,200,studio.command(await body(req)));return true;}
   if(p==='/api/media'&&req.method==='POST'){
    if(req.headers['content-type']!=='image/png')throw new OperationError('请上传 PNG 图片。',415);
    const chunks=[];let size=0;for await(const chunk of req){size+=chunk.length;if(size>8*1024*1024)throw new OperationError('图片不能超过 8 MB。',413);chunks.push(chunk);}
    const bytes=Buffer.concat(chunks);
    if(bytes.length<45||!bytes.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10]))||bytes.toString('ascii',12,16)!=='IHDR'||bytes.readUInt32BE(8)!==13||bytes.toString('ascii',bytes.length-8,bytes.length-4)!=='IEND')throw new OperationError('图片文件无效，请重新选择。');
    const width=bytes.readUInt32BE(16),height=bytes.readUInt32BE(20);
    if(!width||!height||width>4096||height>4096)throw new OperationError('图片尺寸不能超过 4096 × 4096。');
    const dir=path.join(dataDir,'media');mkdirSync(dir,{recursive:true});const name=randomUUID()+'.png';writeFileSync(path.join(dir,name),bytes,{mode:0o600,flag:'wx'});
    json(res,201,{url:'/api/media/'+name,width,height});return true;
   }
   if(p==='/api/operations'&&req.method==='GET'){json(res,200,{...ops.snapshot(),roster:roles.get(),provider:provider.info()});return true;}
   if(p==='/api/provider/check'&&req.method==='POST'){
    const input=await body(req);
    if(testing)throw new OperationError('已有测试进行中，请稍后再试。',409);
    testing=true;
    try{json(res,200,await provider.check(input));return true}finally{testing=false}
   }
   if(p==='/api/provider/preview'&&req.method==='POST'){
    const {prompt}=await body(req);
    if(typeof prompt!=='string'||!prompt.trim()||prompt.length>4000)throw new OperationError('请输入 1–4000 字提示词。');
    if(testing)throw new OperationError('已有试生成任务，请稍后再试。',409);
    testing=true;
    try{const result=await provider.run({step:'image-generate',input:{},trial:prompt.trim()});json(res,200,result.output);return true}finally{testing=false}
   }
   if(p==='/api/provider'&&req.method==='PUT'){json(res,200,provider.save(await body(req)));return true;}
   if(p==='/api/games'&&req.method==='POST'){json(res,201,ops.create(await body(req)));return true;}
   if(p==='/api/games/import'&&req.method==='POST'){const b=await body(req);json(res,200,ops.import(b.games));return true;}
   let m;
   if((m=p.match(/^\/api\/tasks\/([a-f0-9-]+)\/cancel$/))&&req.method==='POST'){json(res,200,ops.cancel(m[1]));return true}
   if((m=p.match(/^\/api\/games\/([a-zA-Z0-9_-]+)$/))&&req.method==='PUT'){const b=await body(req);json(res,200,ops.update(m[1],b.content,b.revision));return true;}
   if((m=p.match(/^\/api\/games\/([a-zA-Z0-9_-]+)\/versions$/))&&req.method==='GET'){json(res,200,ops.versions(m[1]));return true}
   if(p==='/api/tasks/batch'&&req.method==='POST'){json(res,201,ops.batch(await body(req)));return true}
   if((m=p.match(/^\/api\/tasks\/([a-f0-9-]+)\/favorite$/))&&req.method==='PUT'){json(res,200,ops.favorite(m[1],(await body(req)).favorite));return true}
   if(p==='/api/images/plan'&&req.method==='POST'){json(res,200,ops.imagePlan(await body(req)));return true;}
   if(p==='/api/images/generate'&&req.method==='POST'){json(res,201,ops.generate(await body(req)));return true;}
   if(p==='/api/tasks'&&req.method==='POST'){const b=await body(req);json(res,201,ops.start(b.gameId,b.kind,b.revision));return true;}
   if((m=p.match(/^\/api\/tasks\/([a-f0-9-]+)\/retry$/))&&req.method==='POST'){json(res,201,ops.retry(m[1]));return true;}
   if((m=p.match(/^\/api\/tasks\/([a-f0-9-]+)\/review$/))&&req.method==='POST'){const b=await body(req);json(res,200,ops.review(m[1],b.decision,b.note));return true;}
   if(p==='/api/releases'&&req.method==='POST'){const b=await body(req);json(res,201,ops.publish(b.gameIds,b.revisions,b.note));return true;}
   if((m=p.match(/^\/api\/releases\/([a-f0-9-]+)\/catalog$/))&&req.method==='GET'){json(res,200,ops.release(m[1]));return true;}
   if((m=p.match(/^\/api\/media\/([a-f0-9-]+\.png)$/))&&req.method==='GET'){media(res,m[1],url.searchParams.get("size"));return true;}
   throw new OperationError('接口不存在。',404);
  },
 };
}
