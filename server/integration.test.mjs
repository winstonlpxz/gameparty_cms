import {PNG} from 'pngjs';
import test from 'node:test';import assert from 'node:assert/strict';import {mkdtempSync,writeFileSync,rmSync} from 'node:fs';import path from 'node:path';import {tmpdir} from 'node:os';import {spawn} from 'node:child_process';import {hashPassword} from './auth.mjs';
test('authenticated HTTP workflow protects drafts, requires review, persists published catalog',async t=>{
 const dir=mkdtempSync(path.join(tmpdir(),'gameparty-http-'));writeFileSync(path.join(dir,'auth.json'),JSON.stringify(await hashPassword('test-password')));
 const child=spawn(process.execPath,['server/index.mjs'],{env:{...process.env,PORT:'0',DATA_DIR:dir,PUBLIC_ORIGIN:'',TRUST_PROXY:''},stdio:['ignore','pipe','pipe']});t.after(async()=>{child.kill();await new Promise(resolve=>child.once('exit',resolve));rmSync(dir,{recursive:true,force:true});});
 const base=await new Promise((resolve,reject)=>{const timer=setTimeout(()=>reject(Error('server timeout')),5000);child.stdout.on('data',b=>{const m=String(b).match(/http:\/\/127\.0\.0\.1:\d+/);if(m){clearTimeout(timer);resolve(m[0]);}});child.once('error',reject);});
 let cookie='',csrf='';
 async function call(p,method='GET',body,expected=200,authenticated=true){const r=await fetch(base+p,{method,headers:{'Content-Type':'application/json',...(authenticated?{Cookie:cookie,'X-CSRF-Token':csrf}:{})},body:body===undefined?undefined:JSON.stringify(body)});assert.equal(r.status,expected,p);const data=await r.json();return {r,data};}
 await call('/api/operations','GET',undefined,401,false);const login=await call('/api/auth/login','POST',{password:'test-password'});cookie=login.r.headers.get('set-cookie').split(';')[0];csrf=(await call('/api/config')).data.csrf;
 await call('/api/provider/check','POST',{target:'invalid'},401,false)
 await call('/api/provider/check','POST',{target:'invalid'},400)
 const png=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aX1sAAAAASUVORK5CYII=','base64');
 async function upload(bytes,headers={}){return fetch(base+'/api/media',{method:'POST',headers:{Cookie:cookie,'X-CSRF-Token':csrf,'Content-Type':'image/png',...headers},body:bytes});}
 assert.equal((await upload(png,{Cookie:''})).status,401);
 assert.equal((await upload(png,{'X-CSRF-Token':''})).status,403);
 assert.equal((await upload(png,{'Content-Type':'image/svg+xml'})).status,415);
 assert.equal((await upload(Buffer.from('invalid image'))).status,400);
 assert.equal((await upload(Buffer.alloc(8*1024*1024+1))).status,413);
 const oversized=Buffer.from(png);oversized.writeUInt32BE(4097,16);assert.equal((await upload(oversized)).status,400);
 const uploaded=await upload(png);assert.equal(uploaded.status,201);const image=await uploaded.json();assert.equal(image.width,1);
 const imageResponse=await fetch(base+image.url,{headers:{Cookie:cookie}});assert.equal(imageResponse.headers.get('content-type'),'image/png');assert.deepEqual(Buffer.from(await imageResponse.arrayBuffer()),png);
 assert.equal((await fetch(base+image.url)).status,401);
 const large=new PNG({width:900,height:1000});large.data.fill(255);
 const original=(await (await upload(PNG.sync.write(large))).json()).url;
 for(const [suffix,height] of [['?size=thumb',96],['?size=preview',512],['',1000]]){
  const response=await fetch(base+original+suffix,{headers:{Cookie:cookie}})
  assert.equal(PNG.sync.read(Buffer.from(await response.arrayBuffer())).height,height)
 }
 assert.equal((await fetch(base+original+'?size=preview')).status,401)
 const publicImage='/catalog/media/'+image.url.split('/').pop();assert.equal((await fetch(base+publicImage)).status,404);
 const baseline=(await call('/catalog/current.json','GET',undefined,200,false)).data;assert.equal(baseline.games.length,24);
 const content={id:'http-test',name:'HTTP test',players:'3-4',type:'No Props',rules:['轮流猜数字，猜中结束。'],voiceScript:[],tags:[],homepageImage:image.url};
 await call('/api/games','POST',content,401,false);await call('/api/games','POST',content,201);
 const params={gameId:content.id,revision:1,target:'detailImage',content}
 const plan=(await call('/api/images/plan','POST',params)).data
 assert.match(plan.prompt,/详情页插画/)
 await call('/api/images/generate','POST',{...params,prompt:'invalid',configRevision:plan.revision},409)
 const failed=await call("/api/tasks","POST",{gameId:content.id,kind:"text-fill",revision:1},400);assert.match(failed.data.error,/API Key/);assert.equal((await call("/api/operations")).data.tasks.length,0)
 const task=(await call('/api/tasks','POST',{gameId:content.id,kind:'manual',revision:1},201)).data;
 await call('/api/releases','POST',{gameIds:[content.id],revisions:{[content.id]:1}},409);
 await call('/api/tasks/'+task.id+'/review','POST',{decision:'approve'});
 const release=(await call('/api/releases','POST',{gameIds:[content.id],revisions:{[content.id]:2}},201)).data;
 const live=(await call('/catalog/current.json','GET',undefined,200,false)).data;assert.equal(live.games.length,25);assert.equal(live.version,release.version);assert.ok(!JSON.stringify(live).includes('taskId'));
 assert.equal((await fetch(base+publicImage)).status,200);assert.ok(live.games.find(g=>g.id===content.id).homepageImage.includes('/catalog/media/'));
 await call('/api/games/'+content.id,'PUT',{revision:2,content:{...content,name:'New draft'}});assert.equal((await call('/catalog/current.json','GET',undefined,200,false)).data.games.find(g=>g.id===content.id).name,content.name);
 await call('/api/releases','POST',{gameIds:[content.id],revisions:{[content.id]:3}},409);
 await call('/api/auth/logout','POST',{});await call('/api/operations','GET',undefined,401);
});
