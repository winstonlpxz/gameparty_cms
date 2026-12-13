import test from 'node:test'
import assert from 'node:assert/strict'
import {mkdtempSync,rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {createProvider} from './provider.mjs'
import {runtime} from './runtime.mjs'
test('isolated vision binding, protected keys and typed overrides',async t=>{
 const dir=mkdtempSync(tmpdir()+'/runtime-')
 t.after(()=>rmSync(dir,{recursive:true,force:true}))
 const calls=[],cfg={rules:[]}
 const p=runtime(dir,createProvider(dir,{fetcher:async(url,req)=>{
  calls.push(JSON.parse(req.body));return Response.json({choices:[{message:{content:'{"approved":true,"notes":[]}'}}]})
 }}),()=>cfg)
 cfg.rules=['text-fill','text-review','image-generate','image-review'].map(id=>({id,enabled:true,runtime:p.clean(id)}))
 p.save({...p.list()[0],key:'test-secret'})
 assert.throws(()=>p.preflight(['image-review']))
 const s=cfg.rules.at(-1).runtime
 s.model='qwen4-max'
 assert.throws(()=>p.preflight(['image-review']))
 s.model='kimi-k3.1-pro';s.temperature=.18
 p.preflight(['image-review'])
 await p.run({step:'image-review',rule:'test',input:{homepageImage:'https://example.com/image'}})
 assert.equal(calls[0].model,s.model);assert.ok(!('temperature' in calls[0])&&!('top_p' in calls[0]))
 s.model='glm-5.3-flash'
 await p.run({step:'image-review',rule:'test',input:{homepageImage:'https://example.com/image'}})
 assert.equal(calls[1].temperature,.18);assert.equal(calls[1].top_p,1)
 assert.doesNotMatch(JSON.stringify([p.settings(),p.info(),p.list()]),/test-secret/)
 assert.throws(()=>p.clean('image-review',{extra:'{"model":"x"}'}))
 assert.throws(()=>p.save({...p.list()[0],url:'https://other.volces.com'}))
})
