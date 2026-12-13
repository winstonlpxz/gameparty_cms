import test from 'node:test';import assert from 'node:assert/strict';import {mkdtempSync,rmSync} from 'node:fs';import {tmpdir} from 'node:os';import path from 'node:path';
import {createOperations} from './operations.mjs';
const game=(id='one')=>({id,name:id,players:'3-4',type:'No Props',rules:['轮流猜数字，猜中结束。'],voiceScript:[],tags:[]});
const config={revision:3,rules:['text-fill','text-review','image-generate','image-review'].map(id=>({id,title:id,content:'original-rule',enabled:true})),model:{name:'test'}};
async function wait(ops,id){for(let i=0;i<100;i++){const t=ops.snapshot().tasks.find(t=>t.id===id);if(!['queued','running'].includes(t.status))return t;await new Promise(r=>setTimeout(r,5));}throw Error('timeout');}
function setup(t,run,seed=[]){const dir=mkdtempSync(path.join(tmpdir(),'gameparty-test-'));t.after(()=>rmSync(dir,{recursive:true,force:true}));const execute={settings:()=>({textModel:'test',baseUrl:'https://example.com'}),run:run||(async()=>({}))};return {dir,execute,ops:createOperations(dir,{getConfig:()=>config,execute,seed})};}
test('approval is required; stale revision and edited approvals cannot publish',t=>{const {ops}=setup(t);const g=ops.create(game());assert.throws(()=>ops.publish([g.id],{one:1}),/人工审核/);const task=ops.start(g.id,'manual',1);ops.review(task.id,'approve');assert.throws(()=>ops.publish([g.id],{one:1}),/更新/);ops.update(g.id,{...g.content,name:'changed'},2);assert.throws(()=>ops.publish([g.id],{one:3}),/人工审核/);});
test('publishing merges existing live catalog, freezes content and survives restart',t=>{const {ops,dir,execute}=setup(t,null,[game('existing')]);const g=ops.create(game());const task=ops.start(g.id,'manual',1);ops.review(task.id,'approve');const release=ops.publish([g.id],{one:2});assert.deepEqual(release.catalog.games.map(g=>g.id),['existing','one']);ops.update(g.id,{...g.content,name:'new-draft'},2);assert.equal(ops.catalog().games[1].name,'one');assert.equal(createOperations(dir,{getConfig:()=>config,execute}).catalog().version,2);assert.throws(()=>ops.publish([g.id],{one:3}),/人工审核/);});
test('AI candidate does not overwrite original before review; settings are snapshotted',async t=>{const {ops}=setup(t,async ({input})=>({candidate:{...input,name:'generated'},output:{done:true}}));ops.create(game());const task=ops.start('one','text-fill',1);const done=await wait(ops,task.id);assert.equal(done.status,'succeeded');assert.equal(ops.snapshot().games[0].content.name,'one');assert.equal(done.candidate.name,'generated');assert.equal(done.rules[0].content,'original-rule');ops.review(task.id,'reject','需要修正');assert.equal(ops.snapshot().games[0].content.name,'one');assert.equal(ops.snapshot().games[0].status,'needs_changes');});
test('failed review retains evidence and retry skips successful paid steps',async t=>{let generation=0,review=0;const {ops}=setup(t,async ({step,input})=>{if(step==='text-fill'){generation++;return {candidate:{...input,name:'generated'},output:'generated'};}review++;return {approved:review>1,output:{approved:review>1,notes:['review']}};});ops.create(game());const task=ops.start('one','text-pipeline',1);const failed=await wait(ops,task.id);assert.equal(failed.status,'failed');assert.equal(failed.steps[1].output.approved,false);const retry=ops.retry(task.id);const done=await wait(ops,retry.id);assert.equal(done.status,'succeeded');assert.equal(generation,1);assert.equal(review,2);assert.equal(done.retryOf,task.id);});
test('concurrent tasks and game edits are blocked until running task ends',async t=>{let resolve;const {ops}=setup(t,()=>new Promise(r=>resolve=r));ops.create(game());const task=ops.start('one','text-fill',1);assert.throws(()=>ops.start('one','manual',1),/运行中/);assert.throws(()=>ops.update('one',game(),1),/运行中/);resolve({output:{}});await wait(ops,task.id);});
test('import is atomic and rejects duplicate names without overwriting',t=>{const {ops}=setup(t);ops.create(game());assert.throws(()=>ops.import([game('two'),game()]),/重复/);assert.equal(ops.snapshot().games.length,1);});
test('image plans bind target, prompt and review without changing live game or approval',async t=>{
 const original={...game(),homepageImage:'/api/media/a.png'}
 const calls=[]
 const {ops}=setup(t,async req=>{
  calls.push(req)
  if(req.step==='image-review')return {approved:true,output:{approved:true,notes:[]}}
  return {candidate:{...req.input,[req.target]:'/api/media/b.png'}}
 },[original])
 const b={gameId:'one',revision:1,content:original,target:'detailImage',extra:'蓝色',audit:true}
 const plan=ops.imagePlan(b)
 assert.match(plan.prompt,/original-rule.*详情页.*蓝色/s)
 assert.doesNotMatch(plan.prompt,/media/)
 assert.throws(()=>ops.generate({...b,prompt:'tampered',configRevision:3}))
 const job=ops.generate({...b,prompt:plan.prompt,configRevision:3})
 const done=await wait(ops,job.id)
 assert.equal(done.status,'succeeded')
 assert.equal(done.review,null)
 assert.equal(calls[1].target,'detailImage')
 assert.equal(calls[1].input.detailImage,'/api/media/b.png')
 assert.equal(done.candidate.homepageImage,original.homepageImage)
 assert.equal(ops.snapshot().games[0].status,'published')
 assert.deepEqual(ops.snapshot().games[0].content,original)
 assert.equal(ops.update('one',done.candidate,1).status,'draft')
 assert.deepEqual(ops.catalog().games[0],original)
 assert.throws(()=>ops.imagePlan(b),/更新/)
})
test('failed standalone image job leaves game unchanged',async t=>{
 const {ops}=setup(t,async()=>{throw Error('test failure')},[game()])
 const b={gameId:'one',revision:1,content:game(),target:'homepageImage'}
 const {prompt}=ops.imagePlan(b)
 assert.match(prompt,/首页封面/)
 const job=ops.generate({...b,prompt,configRevision:3})
 assert.equal((await wait(ops,job.id)).status,'failed')
 assert.equal(ops.snapshot().games[0].status,'published')
})
test('batch validates all revisions before enqueue and skips draft writes for candidate art',async t=>{
 let calls=0
 const {ops}=setup(t,async ({target,input})=>({candidate:{...input,[target]:'/api/media/'+(++calls)+'.png'}}),[game(),game('two')])
 const b={items:[{gameId:'one',revision:1}],kind:'image-generate',target:'detailImage'}
 assert.throws(()=>ops.batch({...b,items:[...b.items,{gameId:'two',revision:2}]}),/更新/)
 assert.throws(()=>ops.batch({...b,items:[...b.items,...b.items]}))
 assert.equal(ops.snapshot().tasks.length,0)
 const {ids}=ops.batch({...b,count:4})
 assert.equal(ids.length,4)
 await wait(ops,ids[3])
 assert.equal(calls,4)
 assert.equal(ops.snapshot().games[0].content.detailImage,undefined)
 ops.favorite(ids[2],true)
 assert.equal(ops.snapshot().tasks.find(x=>x.id===ids[2]).favorite,true)
 assert.equal(ops.snapshot().tasks[0].candidate.detailImage,'/api/media/4.png')
})
test('draft history survives restart, returns independent copies and keeps 30 prior revisions',t=>{
 const {ops,dir,execute}=setup(t,null,[game()])
 for(let i=1;i<=32;i++)ops.update('one',{...game(),name:'game'+i},i)
 const restored=createOperations(dir,{getConfig:()=>config,execute})
 const rows=restored.versions('one')
 assert.equal(rows.length,31);assert.equal(rows[0].revision,33);assert.equal(rows[30].revision,3)
 rows[1].content.name='mutated'
 assert.equal(restored.versions('one')[1].content.name,'game31')
 assert.equal(restored.catalog().games[0].name,'one')
})
test('bulk manual review creates one pending task per game without publishing',t=>{
 const {ops}=setup(t,null,[game(),game('two')])
 const {ids}=ops.batch({kind:'manual',items:['one','two'].map(gameId=>({gameId,revision:1}))})
 assert.equal(ids.length,2)
 assert.ok(ops.snapshot().tasks.every(v=>v.review==='pending'))
 ops.review(ids[0],'approve')
 assert.equal(ops.versions('one').length,2)
 assert.equal(ops.catalog().version,1)
})
test('queue cancellation and review retry retain generated image and stages',async t=>{
 let release,calls=0,checks=0
 const {ops,execute}=setup(t,async({input,step,onProgress})=>{
  if(step==='image-review'){
   if(!checks++)throw Error('review unavailable')
   return {approved:true}
  }
  calls++;await new Promise(r=>release=r);onProgress('保存图片')
  return {candidate:{...input,homepageImage:'/api/media/a.png'}}
 },[game()])
 execute.preflight=()=>{}
 const {ids}=ops.batch({kind:'image-generate',items:[{gameId:'one',revision:1}],count:2,audit:true})
 assert.throws(()=>ops.cancel(ids[0]))
 assert.equal(ops.cancel(ids[1]).status,'cancelled')
 release()
 const failed=await wait(ops,ids[0])
 assert.equal(failed.status,'failed')
 assert.ok(failed.events.some(e=>e.message==='保存图片'))
 const done=await wait(ops,ops.retry(failed.id).id)
 assert.equal(done.status,'succeeded')
 assert.equal(done.candidate.homepageImage,'/api/media/a.png')
 assert.equal(checks,2);assert.equal(calls,1)
})
