import {createRoles} from './roles.mjs';
import {createStudio} from './studio.mjs';
import http from 'node:http';
import {independentConfig,ruleConfig} from './config.mjs';
import {createOperations} from './operations.mjs';
import {createProvider} from './provider.mjs';
import {operationsApi} from './operations-api.mjs';
import { readFile, writeFile, mkdir, rename } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { createAuth, sessionToken, sessionCookie } from './auth.mjs';
const root = fileURLToPath(new URL('../', import.meta.url));
const dataDir = process.env.DATA_DIR || path.join(root, 'data');
const publicOrigin = process.env.PUBLIC_ORIGIN ? new URL(process.env.PUBLIC_ORIGIN) : null;
const secureCookies = publicOrigin?.protocol === 'https:';
const trustedProxy = process.env.TRUST_PROXY === '1';
const localOrigins = ['http://127.0.0.1:5173','http://localhost:5173','http://127.0.0.1:4310','http://localhost:4310'];
const allowedOrigins = publicOrigin ? [publicOrigin.origin] : localOrigins;
const file = path.join(dataDir, 'config.json');
const credential = JSON.parse(await readFile(path.join(dataDir, 'auth.json'), 'utf8').catch(() => {throw Error('请先运行 npm run password 设置入口密码。');}));
const auth = createAuth(credential,path.join(dataDir,'sessions.json'));
const defaults = independentConfig(JSON.parse(await readFile(path.join(root, 'server/defaults.json'), 'utf8').catch(e=>{if(e.code!=='ENOENT')throw e;return readFile(path.join(root,'server/defaults.example.json'),'utf8')})));
await mkdir(dataDir, { recursive: true });
let config;
try { config = JSON.parse(await readFile(file, 'utf8')); } catch (e) { if (e.code !== 'ENOENT') throw e; config = defaults; await writeFile(file, JSON.stringify(config, null, 2), { mode: 0o600 }); }
const standaloneConfig=independentConfig(config);
if(JSON.stringify(standaloneConfig)!==JSON.stringify(config)){await writeFile(file+'.tmp',JSON.stringify(standaloneConfig,null,2),{mode:0o600});await rename(file+'.tmp',file);config=standaloneConfig;}
const roles=createRoles(dataDir);
import {runtime} from './runtime.mjs'
const provider=runtime(dataDir,createProvider(dataDir),()=>config)
if(config.rules.some(r=>!r.runtime)){
 const prev=structuredClone(config)
 for(const r of config.rules)r.runtime=provider.clean(r.id,r.runtime)
 config.history.unshift({revision:prev.revision,updatedAt:prev.updatedAt,snapshot:{...prev,history:[]}})
 config.revision++;config.updatedAt=new Date().toISOString()
 await writeFile(file+'.tmp',JSON.stringify(config),{mode:0o600});await rename(file+'.tmp',file)
}
const baseline=JSON.parse(await readFile(path.join(root,'server/catalog-baseline.json'),'utf8'));
const operations=createOperations(dataDir,{roles,getConfig:()=>config,execute:provider,publicOrigin:publicOrigin?.origin||'http://127.0.0.1:5173',seed:baseline});
const studio=createStudio(dataDir,operations,provider,()=>config);
const operationsRoutes=operationsApi({roles,studio,ops:operations,provider,dataDir,json});
function validate(c) {
  if(!c||![1,2].includes(c.schemaVersion)||!Array.isArray(c.rules)||c.rules.length!==4)throw Error('配置格式不正确，需要完整的四项规则。');
  for(const r of defaults.rules){const entry=c.rules.find(x=>x.id===r.id);if(!entry||typeof entry.title!=='string'||!entry.title.trim()||typeof entry.content!=='string'||!entry.content.trim()||entry.content.length>200000||typeof entry.enabled!=='boolean')throw Error('规则名称与内容不能为空，内容最多 20 万字。');}
  const clean=ruleConfig(c);
  return {schemaVersion:2,rules:defaults.rules.map(r=>{const x=clean.rules.find(v=>v.id===r.id);return {id:r.id,category:r.category,title:x.title,content:x.content,enabled:x.enabled,runtime:provider.clean(r.id,x.runtime||config.rules.find(a=>a.id===r.id)?.runtime)};})};
}
function json(res, status, value) { res.writeHead(status, {'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store','X-Content-Type-Options':'nosniff'});res.end(JSON.stringify(value)); }
let saving = false;
const server = http.createServer(async (req,res) => {
  try {
    if (publicOrigin ? req.headers.host !== publicOrigin.host : !/^(127\.0\.0\.1|localhost)(:\d+)?$/.test(req.headers.host || '')) return json(res,403,{error:'请求域名无效。'});
    const url = new URL(req.url, 'http://localhost');
    if(operationsRoutes.public(req,res,url))return;
    const token = sessionToken(req);
    const session = auth.get(token);
    if (url.pathname === '/api/auth/session' && req.method === 'GET') return json(res, 200, {authenticated: !!session});
    if (url.pathname === '/api/auth/login' && req.method === 'POST') {
      if (!req.headers['content-type']?.startsWith('application/json')) return json(res,415,{error:'请求必须为 JSON。'});
      if (req.headers.origin && !allowedOrigins.includes(req.headers.origin)) return json(res,403,{error:'请求来源无效。'});
      let raw = ''; for await (const chunk of req) {raw += chunk; if (Buffer.byteLength(raw)>4096) return json(res,413,{error:'密码过长。'});}
      let input;try {input=JSON.parse(raw);} catch {return json(res,400,{error:'请求格式错误。'});}
      const fromProxy=trustedProxy && ['127.0.0.1','::1','::ffff:127.0.0.1'].includes(req.socket.remoteAddress);
      const address=fromProxy ? req.headers['x-real-ip'] || req.socket.remoteAddress : req.socket.remoteAddress;
      const result=await auth.login(input.password,address || 'local');
      if (result.status!==200) return json(res,result.status,{error:result.error});
      if (token) auth.logout(token);
      res.setHeader('Set-Cookie',sessionCookie(result.token,secureCookies || !!req.socket.encrypted));
      return json(res,200,{authenticated:true});
    }
    if (url.pathname.startsWith('/api/') && !session) return json(res,401,{error:'请先登录。'});
    const csrf=session?.csrf;
    if(await operationsRoutes.private(req,res,url,csrf))return;
    if (url.pathname === '/api/auth/logout' && req.method === 'POST') {
      if(req.headers['x-csrf-token']!==csrf) return json(res,403,{error:'会话已更新，请刷新后重试。'});
      auth.logout(token);res.setHeader('Set-Cookie',sessionCookie('',secureCookies || !!req.socket.encrypted));return json(res,200,{authenticated:false});
    }
    if (url.pathname === '/api/config' && req.method === 'GET') return json(res,200,{config,csrf});
    if(url.pathname==='/api/config/preview'&&req.method==='POST'){
      if(req.headers['x-csrf-token']!==csrf)return json(res,403,{error:'会话已更新，请刷新后重试。'});
      if(!req.headers['content-type']?.startsWith('application/json'))return json(res,415,{error:'请求必须为 JSON。'});
      let raw='';for await(const chunk of req){raw+=chunk;if(Buffer.byteLength(raw)>2000000)return json(res,413,{error:'配置文件不能超过 2 MB。'});}
      try{return json(res,200,validate(JSON.parse(raw)));}catch(e){return json(res,400,{error:e.message});}
    }
    if (url.pathname === '/api/config' && req.method === 'PUT') {
      if (req.headers['x-csrf-token'] !== csrf) return json(res,403,{error:'页面会话已更新，请刷新后重试。'});
      if (!req.headers['content-type']?.startsWith('application/json')) return json(res,415,{error:'请求必须为 JSON。'});
      let raw=''; for await (const chunk of req) {raw+=chunk;if(Buffer.byteLength(raw)>2000000) return json(res,413,{error:'配置文件不能超过 2 MB。'});}
      let input; try {input=JSON.parse(raw);} catch {return json(res,400,{error:'JSON 格式错误。'});}
      let next;try {next=validate(input);} catch(e) {return json(res,400,{error:e.message});}
      if (saving || input.revision !== config.revision) return json(res,409,{error:'配置已在其他页面更新，请刷新页面后重新修改。'});
      saving=true;
      try {
        next.revision=config.revision+1;next.updatedAt=new Date().toISOString();
        next.history=[{revision:config.revision,updatedAt:config.updatedAt,snapshot:{...config,history:[]}},...config.history].slice(0,20);
        const temp=file+'.tmp';await writeFile(temp,JSON.stringify(next,null,2),{mode:0o600});await rename(temp,file);config=next;
        return json(res,200,{config,csrf});
      } finally {saving=false;}
    }
    if (url.pathname.startsWith('/api/')) return json(res,404,{error:'接口不存在。'});
    if (req.method !== 'GET') return json(res,405,{error:'不支持的请求方式。'});
    const requested=path.resolve(root,'dist','.'+decodeURIComponent(url.pathname));const dist=path.join(root,'dist');
    if (requested !== dist && !requested.startsWith(dist+path.sep)) return json(res,403,{error:'路径无效。'});
    let body, target=requested;
    try {body=await readFile(target);} catch {target=path.join(dist,'index.html');try{body=await readFile(target);}catch{return json(res,404,{error:'请先执行 npm run build，开发时使用 npm run dev。'});}}
    const types={'.jpg':'image/jpeg','.html':'text/html; charset=utf-8','.js':'text/javascript','.css':'text/css','.svg':'image/svg+xml'};
    res.writeHead(200,{'Content-Type':types[path.extname(target)]||'application/octet-stream','X-Content-Type-Options':'nosniff','Cache-Control':target.endsWith('.html')?'no-store':'public, max-age=3600'});res.end(body);
  } catch(e) {if(e.status)return json(res,e.status,{error:e.message});console.error(e.message);json(res,500,{error:'保存或读取失败，请检查服务和磁盘权限。'});}
});
server.listen(Number(process.env.PORT||4310),'127.0.0.1',()=>console.log(`局友团配置服务 http://127.0.0.1:${server.address().port}`));
