import test from 'node:test';import assert from 'node:assert/strict';import {mkdtempSync,readFileSync,rmSync} from 'node:fs';import path from 'node:path';import {tmpdir} from 'node:os';import {createProvider} from './provider.mjs';
const game={id:'one',name:'one',players:'3-4',type:'No Props',rules:['规则'],voiceScript:[],tags:[]};
function setup(t,fetcher){const dir=mkdtempSync(path.join(tmpdir(),'provider-test-'));t.after(()=>rmSync(dir,{recursive:true,force:true}));const provider=createProvider(dir,{fetcher});return {provider,dir};}
test('secret is write-only, persisted separately, and preserved on later settings save',t=>{const {provider,dir}=setup(t);const input={...provider.settings(),apiKey:'test-secret'};const result=provider.save(input);assert.equal(result.hasApiKey,true);assert.ok(!JSON.stringify(result).includes('test-secret'));assert.ok(!readFileSync(path.join(dir,'provider.json'),'utf8').includes('test-secret'));provider.save(provider.settings());assert.equal(provider.info().hasApiKey,true);assert.equal(JSON.parse(readFileSync(path.join(dir,'provider-secret.json'),'utf8')).apiKey,'test-secret');});
test('gateway enforces HTTPS and rejects foreign hosts before receiving secret',t=>{const {provider}=setup(t);for(const baseUrl of ['http://127.0.0.1:80','https://example.com/v1','https://user:password@ark.cn-beijing.volces.com/v1'])assert.throws(()=>provider.save({...provider.settings(),baseUrl}),/火山引擎/);});
test('missing key fails explicitly instead of producing simulated success',async t=>{const {provider}=setup(t);await assert.rejects(provider.run({step:'text-fill',input:game,rule:'rule',provider:provider.settings()}),/API Key/);});
test('compatible chat request respects exact endpoint and returns isolated candidate',async t=>{let captured;const {provider}=setup(t,async(url,options)=>{captured={url,options};return new Response(JSON.stringify({choices:[{message:{content:JSON.stringify({...game,name:'new'})}}],usage:{total_tokens:10}}));});provider.save({...provider.settings(),apiKey:'test-secret'});const result=await provider.run({step:'text-fill',input:game,rule:'rule',provider:provider.settings()});assert.equal(result.candidate.name,'new');assert.equal(game.name,'one');assert.ok(captured.url.endsWith('/v1/chat/completions'));assert.equal(captured.options.redirect,'error');assert.equal(JSON.parse(captured.options.body).model,provider.settings().textModel);assert.equal(result.usage.total_tokens,10);});
test('invalid review JSON fails closed and provider errors do not expose secret',async t=>{let invalid=true;const {provider}=setup(t,async()=>invalid?new Response(JSON.stringify({choices:[{message:{content:'{"approved":"yes","notes":[]}'}}]})):new Response('test-secret',{status:401}));provider.save({...provider.settings(),apiKey:'test-secret'});await assert.rejects(provider.run({step:'text-review',input:game,rule:'rule'}),/审核结果/);invalid=false;await assert.rejects(provider.run({step:'text-review',input:game,rule:'rule'}),e=>e.message.includes('HTTP 401')&&!e.message.includes('test-secret'));});
test('image model and gateway are independent and retain text credentials across restarts',async t=>{
 const calls=[]
 const fetcher=async(url,o)=>{calls.push([url,o.headers.Authorization,JSON.parse(o.body).model]);return new Response(JSON.stringify({data:[{b64_json:'iVBORw0KGgo='}]}))}
 const {provider,dir}=setup(t,fetcher)
 provider.save({...provider.settings(),apiKey:'text-secret',imageModel:'old'})
 const image={scope:'image',imageModel:'paint',imageBaseUrl:'https://ark.cn-beijing.volces.com/api/v3'}
 assert.throws(()=>provider.save(image))
 provider.save({...image,imageApiKey:'paint-secret',textModel:'ignored'})
 provider.save({scope:'text',imageModel:'ignored',apiKey:'updated'})
 const p=createProvider(dir,{fetcher})
 assert.equal(p.info().textModel,'qwen4-max')
 assert.ok(!JSON.stringify(p.info()).includes('secret'))
 const task={step:'image-generate',input:game,rule:'test'}
 await p.run(task)
 assert.deepEqual(calls[0],[image.imageBaseUrl+'/images/generations','Bearer paint-secret','paint'])
 p.save({...image,imageBaseUrl:''})
 await p.run(task)
 assert.equal(calls[1][1],'Bearer updated')
 assert.equal(calls[1][0],p.info().baseUrl+'/images/generations')
})
test('Seedream uses saved parameters, stores URL output and never forwards the key to storage',async t=>{
 let sent,storageHeaders
 const {provider,dir}=setup(t,async(url,opts)=>{
 if(url.endsWith('/images/generations')){
 sent=JSON.parse(opts.body)
 return Response.json({data:[{url:'https://example.tos-cn-beijing.volces.com/test.png'}]})
 }
 storageHeaders=opts.headers||{}
 return new Response(Buffer.from('iVBORw0KGgo=','base64'))
 })
 const seedream={size:'2K',response_format:'url',background:'transparent',watermark:true}
 const config={scope:'image',imageBaseUrl:'https://ark.cn-beijing.volces.com/api/v3',imageApiKey:'fake',imageModel:'doubao-seedream-5-5-261028',seedream}
 provider.save(config)
 const result=await provider.run({step:'image-generate',trial:'刺绣贴纸',input:{}})
 assert.deepEqual(sent,{...seedream,model:config.imageModel,prompt:'刺绣贴纸',stream:false,output_format:'png'})
 const detail=await provider.run({step:'image-generate',target:'detailImage',prompt:'详情插画',input:{homepageImage:'original'}})
 assert.equal(sent.prompt,'详情插画')
 assert.equal(detail.candidate.homepageImage,'original')
 assert.match(detail.output.detailImage,/^\/api\/media\//)
 assert.deepEqual(storageHeaders,{})
 assert.equal(readFileSync(path.join(dir,'media',path.basename(result.output.homepageImage))).length,8)
 assert.throws(()=>provider.save({...config,seedream:{...seedream,size:'invalid'}}))
})
test('Seedream resolution presets and inclusive area and ratio limits',t=>{
 const {provider}=setup(t)
 const save=size=>provider.save({scope:'image',imageBaseUrl:'https://ark.cn-beijing.volces.com/api/v3',imageApiKey:'fake',imageModel:'seedream',seedream:{size,response_format:'url',background:'transparent',watermark:true}})
 for(const size of ['1K','1.5K','2K','1280x720','2880x2880','3840x2160','10240x640','640x10240'])assert.equal(save(size).seedream.size,size)
 assert.equal(save('3840×2160').seedream.size,'3840x2160')
 for(const size of ['3K','4K','1279x720','2881x2880','10241x640','640x10241'])assert.throws(()=>save(size))
})
test('connection checks use temporary or stored keys without changing saved configuration',async t=>{
 const calls=[]
 const {provider}=setup(t,async(url,o)=>{
  calls.push([url,o.headers.Authorization,JSON.parse(o.body).model])
  return Response.json(url.endsWith('/images/generations')?{data:[{b64_json:'iVBORw0KGgo='}]}:{choices:[{message:{content:'OK'}}]})
 })
 provider.save({scope:'text',apiKey:'saved'})
 const before=provider.info()
 const checked=await provider.check({target:'text',textModel:'candidate',apiKey:'temp'})
 assert.equal(checked.model,'candidate')
 await provider.check({target:'review'})
 const image=await provider.check({target:'image',imageModel:'paint',imageApiKey:'img',imageBaseUrl:'https://ark.cn-beijing.volces.com/api/v3'})
 assert.match(image.preview,/^\/api\/media\//)
 assert.deepEqual(calls.map(x=>x.slice(1)),[['Bearer temp','candidate'],['Bearer saved',before.reviewModel],['Bearer img','paint']])
 assert.deepEqual(provider.info(),before)
 await assert.rejects(provider.check({target:'text',baseUrl:'https://ark.cn-beijing.volces.com/api/v3'}),/API Key/)
 await assert.rejects(provider.check({target:'image',imageModel:'paint',imageBaseUrl:'https://ark.cn-beijing.volces.com/api/v3'}),/独立密钥/)
 assert.equal(calls.length,3)
})
test('connection checks reject invalid responses and redact upstream errors',async t=>{
 let invalid=true
 const {provider}=setup(t,async()=>invalid?Response.json({}):new Response('private',{status:401}))
 await assert.rejects(provider.check({target:'text',apiKey:'temporary'}),/有效的对话/)
 invalid=false
 await assert.rejects(provider.check({target:'review',apiKey:'temporary'}),e=>e.message.includes('401')&&!e.message.includes('private'))
})
