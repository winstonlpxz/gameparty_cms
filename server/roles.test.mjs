import test from 'node:test'
import assert from 'node:assert/strict'
import {mkdtempSync,rmSync,writeFileSync} from 'node:fs'
import {tmpdir} from 'node:os'
import path from 'node:path'
import {createRoles} from './roles.mjs'
import {createProvider} from './provider.mjs'
import {createOperations} from './operations.mjs'
const sheet='/api/media/a.png'
const game={name:'猜动作',id:'test',players:'2',tags:['动作'],type:'No Props',rules:['轮流猜动作'],voiceScript:[]}
function setup(t){
 const dir=mkdtempSync(path.join(tmpdir(),'cast-'))
 t.after(()=>rmSync(dir,{recursive:true,force:true}))
 const calls=[]
 const provider=createProvider(dir,{fetcher:async(url,opts)=>{
  const body=JSON.parse(opts.body);calls.push(body)
  if(body.image)return Response.json({data:[{b64_json:'iVBORw0KGgo='}]})
  const result=body.messages.length===1?{species:'云',appearance:'蓝',locks:'云形',avoid:'红',colors:['#0000ff','#ffffff','#000000']}:{approved:true,notes:[],roles:[{name:'A',approved:false,note:'漏画'}]}
  return Response.json({choices:[{message:{content:JSON.stringify(result)}}]})
 }})
 writeFileSync(path.join(dir,'media/a.png'),Buffer.from('iVBORw0KGgo=','base64'))
 provider.save({apiKey:'test',imageModel:'doubao-seedream-5-5-261028'})
 const store=createRoles(dir)
 store.save({revision:0,roles:['A','B','C'].map(id=>({name:id,id,enabled:true,sheet,species:'测试',locks:'蓝',tags:id==='C'?'动作':'猜词',personality:'',appearance:'',avoid:'',colors:['#102030','#303030','#000000']})),style:'手绘',reference:sheet})
 return {dir,provider,store,calls}
}
test('roster version, automatic picks, lead, disabled members and local media',t=>{
 const {store,dir}=setup(t)
 assert.deepEqual(store.choose(game).roles.map(x=>x.id),['C','A'])
 assert.equal(store.choose(game,{mode:'all',lead:'B'}).roles[0].id,'B')
 const data=store.get();data.roles[0].enabled=false;store.save(data)
 assert.throws(()=>store.save(data),/刷新/)
 assert.throws(()=>store.choose(game,{mode:'manual',ids:['A']}),/启用/)
 assert.equal(createRoles(dir).get().revision,2)
 assert.throws(()=>store.media('https://example.org/image.png'))
})
test('generation and review send ordered visuals, reject failed member, persist snapshot',async t=>{
 const {store,provider,dir,calls}=setup(t)
 const config={revision:2,rules:['image-generate','image-review'].map(id=>({id,title:id,content:'规则',enabled:true}))}
 const ops=createOperations(dir,{roles:store,execute:provider,getConfig:()=>config,seed:[game]})
 const b={gameId:game.id,revision:1,content:game,target:'detailImage',audit:true,selection:{mode:'manual',ids:['A']}}
 const plan=ops.imagePlan(b)
 const start={...b,prompt:plan.prompt,configRevision:2,castRevision:1}
 ops.generate(start)
 store.save({...store.get(),style:'新画风'})
 for(let i=0;i<50&&ops.snapshot().tasks[0].status==='running';i++)await new Promise(r=>setTimeout(r,5))
 const task=ops.snapshot().tasks[0]
 assert.equal(task.cast.style,'手绘')
 assert.equal(task.status,'failed')
 assert.equal(task.steps[1].output.approved,false)
 assert.equal(calls[0].image.length,2)
 assert.equal(calls[1].messages[1].content.length,4)
 assert.throws(()=>ops.generate(start),/变更/)
 assert.equal((await provider.identify(sheet)).species,'云')
})
