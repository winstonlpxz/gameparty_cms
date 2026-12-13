import test from 'node:test'
import assert from 'node:assert/strict'
import {mkdtempSync,rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {createStudio} from './studio.mjs'
import {createProvider} from './provider.mjs'
import {createOperations} from './operations.mjs'
import {setTimeout as wait} from 'node:timers/promises'
test('studio compares models, isolates drafts, preserves follow-up and cancellation',async t=>{
 const dir=mkdtempSync(tmpdir()+'/studio-')
 t.after(()=>rmSync(dir,{recursive:true,force:true}))
 const inputs=[]
 const provider=createProvider(dir,{fetcher:async(_,req)=>{
 const b=JSON.parse(req.body),input=JSON.parse(b.messages[1].content)
 inputs.push(input)
 const result=Array.isArray(input)?{approved:input[0].name==='qwen4-max',notes:[]}:{games:[{name:b.model,type:'Dice',players:'2',rules:['轮流投骰子']}]}
 return new Response(JSON.stringify({choices:[{message:{content:JSON.stringify(result)}}]}))
 }})
 provider.save({...provider.settings(),apiKey:'test'})
 const config=()=>({revision:1,rules:['text-fill','text-review','image-generate','image-review'].map(id=>({id,enabled:true,content:'测试'}))})
 const ops=createOperations(dir,{getConfig:config,execute:provider})
 const s=createStudio(dir,ops,provider,config)
 const action='start',prompt='双人游戏',models=provider.info().models.slice(0,2)
 const j=s.command({action,prompt,models,lab:true})
 for(let i=0;i<30&&j.results.some(r=>!r.done);i++)await wait(10)
 const [a,b]=j.results
 assert.equal(a.review.approved,true);assert.equal(b.review.approved,false)
 assert.equal(ops.snapshot().games.length,0)
 assert.throws(()=>s.command({action:'adopt',id:j.id,result:b.id}))
 const follow=s.command({action,prompt:'简化',id:j.id,result:a.id})
 assert.equal(inputs.at(-1).previous[0].name,a.model)
 s.command({action:'cancel',id:follow.id});await wait(10)
 assert.equal(follow.results[0].error,'已取消')
 s.command({action:'adopt',id:j.id,result:a.id})
 assert.equal(ops.snapshot().games[0].status,'draft')
 assert.throws(()=>s.command({action:'adopt',id:j.id,result:a.id}))
 const art={action:'illustrate',id:j.id,result:a.id,gameId:a.games[0].id}
 assert.throws(()=>s.command({...art,gameId:'wrong'}))
 s.command(art)
 assert.equal(ops.snapshot().tasks[0].image.audit,true)
 assert.throws(()=>s.command(art))
 await wait(10)
 assert.equal(createStudio(dir,ops,provider,config).list().jobs.length,2)
})
