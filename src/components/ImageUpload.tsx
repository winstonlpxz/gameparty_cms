import ZoomImage from './ZoomImage'
import {useEffect,useId,useRef,useState} from 'react'
import './ImageUpload.css'

export function ImagePreview({src,alt}:{src:string;alt:string}){
 const [failed,setFailed]=useState(false)
 if(!src)return <div className="image-placeholder">暂无图片</div>
 const local=/^\/api\/media\/[a-f0-9-]+\.png$/.test(src)
 return <div className="image-preview">{failed?<span role="status">图片加载失败，请重新上传</span>:<ZoomImage key={src} original={src} loading="lazy" src={local?src+'?size=preview':undefined} alt={alt} referrerPolicy="no-referrer" onError={()=>setFailed(true)}/>}</div>
}
async function prepareImage(file:File):Promise<Blob>{
 if(!['image/png','image/jpeg','image/webp'].includes(file.type))throw Error('请选择 PNG、JPG 或 WebP 图片。')
 if(file.size>8*1024*1024)throw Error('图片不能超过 8 MB。')
 const url=URL.createObjectURL(file)
 try{
  const image=new Image();image.src=url;await image.decode()
  if(image.naturalWidth>4096||image.naturalHeight>4096)throw Error('图片尺寸不能超过 4096 × 4096。')
  const canvas=document.createElement('canvas');canvas.width=image.naturalWidth;canvas.height=image.naturalHeight
  const ctx=canvas.getContext('2d');if(!ctx)throw Error('浏览器无法处理图片。')
  ctx.drawImage(image,0,0)
  const blob=await new Promise<Blob>((resolve,reject)=>canvas.toBlob(b=>b?resolve(b):reject(Error('无法处理图片，请重新选择。')),'image/png'))
  if(blob.size>8*1024*1024)throw Error('转换后的图片超过 8 MB，请缩小图片后重试。')
  return blob
 }catch(e){if(e instanceof DOMException)throw Error('图片无法读取，请重新选择。');throw e}finally{URL.revokeObjectURL(url)}
}
export default function ImageUpload({children,name,label,value,csrf,disabled,onChange,onBusyChange}:{children?:import("react").ReactNode;name:string;label:string;value:string;csrf:string;disabled:boolean;onChange:(value:string)=>void;onBusyChange:(busy:boolean)=>void}){
 const id=useId(),input=useRef<HTMLInputElement>(null),controller=useRef<AbortController|null>(null)
 const [previous,undo]=useState<string|null>(null)
 const [uploading,setUploading]=useState(false),[error,setError]=useState(''),[message,setMessage]=useState('')
 useEffect(()=>()=>{controller.current?.abort()},[])
 async function upload(file?:File){
  if(!file)return
  const request=new AbortController();controller.current=request;setUploading(true);onBusyChange(true);setError('');setMessage('')
  try{
   const blob=await prepareImage(file);if(request.signal.aborted)return
   const response=await fetch('/api/media',{method:'POST',headers:{'Content-Type':'image/png','X-CSRF-Token':csrf},body:blob,signal:request.signal})
   if(response.status===401)window.dispatchEvent(new Event('auth-expired'))
   const result=await response.json().catch(()=>{throw Error('上传失败，请稍后重试。')})
   if(!response.ok)throw Error(result.error||'上传失败，请稍后重试。')
   if(!request.signal.aborted){undo(value);onChange(result.url);setMessage(name==='test-image'?'仅用于本次测试。':'上传完成，保存游戏后生效。')}
  }catch(e){if(!request.signal.aborted)setError(e instanceof Error?e.message:'上传失败。')}finally{if(!request.signal.aborted){setUploading(false);onBusyChange(false);if(input.current)input.current.value=''}}
 }
 return <fieldset className={name==="test-image"?"image-upload test-sample":"image-upload"} disabled={disabled||uploading} aria-busy={uploading}>
  <legend>{label}</legend>
  {(value||name!=="test-image")&&<ImagePreview key={value} src={value} alt={label}/>}
  <div className="image-upload-actions">{children}<input ref={input} className="sr-only" id={id} name={name} type="file" accept="image/png,image/jpeg,image/webp" aria-describedby={id+'-help'} aria-invalid={!!error} onChange={e=>void upload(e.currentTarget.files?.[0])}/><label className="image-file-label" htmlFor={id}>{uploading?'正在上传…':value?'替换图片':'上传图片'}</label>{value&&<button type="button" onClick={()=>{undo(value);onChange('');setError('');setMessage('')}}>移除</button>}{previous!==null&&value!==previous&&<button type="button" onClick={()=>{onChange(previous);undo(null);setMessage('');setError('')}}>撤销</button>}</div>
  <p id={id+'-help'} className="image-help">PNG / JPG / WebP · 最大 8 MB</p>
  <p className="image-error" role="alert">{error}</p><p className="image-upload-status" role="status">{message}</p>
 </fieldset>
}
