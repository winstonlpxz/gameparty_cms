import type {Report} from './TestReport'
export async function runTest(body:unknown,csrf:string,stage:(v:string)=>void):Promise<Report>{
 const res=await fetch('/api/provider/test',{method:'POST',headers:{Accept:'application/x-ndjson','Content-Type':'application/json','X-CSRF-Token':csrf},body:JSON.stringify(body)})
 if(res.status===401)window.dispatchEvent(new Event('auth-expired'))
 if(!res.ok||!res.body)throw Error((await res.json().catch(()=>null))?.error||'请求失败')
 const reader=res.body.pipeThrough(new TextDecoderStream()).getReader()
 let rest=''
 for(;;){
  const chunk=await reader.read()
  if(chunk.done)break
  const lines=(rest+chunk.value).split('\n');rest=lines.pop()||''
  for(const line of lines){
   const d=JSON.parse(line)
   if(d.error)throw Error(d.error)
   if(d.stage)stage(d.stage)
   if(d.report)return d.report
  }
 }
 throw Error('测试连接中断，请检查网络')
}
