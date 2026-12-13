import {useRef,useState,useLayoutEffect,type ImgHTMLAttributes} from 'react'
import {createPortal} from 'react-dom'
import './ZoomImage.css'

export default function ZoomImage({original,...props}:ImgHTMLAttributes<HTMLImageElement> & {original?:string}){
 const modal=useRef<HTMLDialogElement>(null)
 const stage=useRef<HTMLDivElement>(null)
 const [ratio,setRatio]=useState(1)
 const [zoom,setZoom]=useState(1)
 const [open,setOpen]=useState(false)
 const gesture=useRef({x:0,y:0,left:0,top:0,moved:false})
 function adjacent(delta:number){
  const buttons=Array.from((modal.current?.parentElement||document.body).querySelectorAll<HTMLButtonElement>('button.zoom-trigger')).filter(b=>b.offsetWidth&&b.closest('dialog')===trigger.current?.closest('dialog'))
  const i=buttons.indexOf(trigger.current!)
  if(i<0||buttons.length<2)return
  modal.current?.close()
  buttons[(i+delta+buttons.length)%buttons.length].click()
 }
 const trigger=useRef<HTMLButtonElement>(null)
 useLayoutEffect(()=>{
   if(!open)return
   const area=stage.current!
   let last=0
   function wheel(e:WheelEvent){
    if(e.ctrlKey||!e.deltaY)return
    e.preventDefault()
    if(e.timeStamp-last<85)return
    last=e.timeStamp
    setZoom(z=>Math.max(1,Math.min(5,z+(e.deltaY<0?.5:-.5))))
   }
   area.addEventListener('wheel',wheel,{passive:false})
   return()=>area.removeEventListener('wheel',wheel)
 },[open])
 useLayoutEffect(()=>{
   if(!open)return
   const dialog=modal.current!,area=stage.current!
   if(!dialog.open)dialog.showModal()
   area.scrollLeft=(area.scrollWidth-area.clientWidth)/2
   area.scrollTop=(area.scrollHeight-area.clientHeight)/2
 },[open,zoom])
 return <><button ref={trigger} type="button" className="zoom-trigger" aria-label={'放大查看'+props.alt} aria-haspopup="dialog" onClick={e=>{const img=e.currentTarget.querySelector("img");setRatio(img?.naturalHeight?img.naturalWidth/img.naturalHeight:1);setOpen(true)}}>{props.src?<img {...props}/>:"点击查看外部图片"}</button>
 {open&&createPortal(<dialog onKeyDown={e=>{if(e.key==='ArrowLeft'||e.key==='ArrowRight'){e.preventDefault();adjacent(e.key==='ArrowLeft'?-1:1)}}} ref={modal} className="zoom-dialog" aria-label={props.alt||'图片预览'} onClose={()=>{setOpen(false);setZoom(1)}} onClick={e=>{if(e.target===modal.current||e.target===stage.current)modal.current?.close()}}>
 <div className="zoom-tools">
 <button type="button" aria-label="关闭大图" onClick={()=>modal.current?.close()}>×</button>
 <button type="button" aria-label="缩小" disabled={zoom<=1} onClick={()=>setZoom(zoom-.5)}>−</button>
 <button type="button" aria-label="恢复适屏" onClick={()=>setZoom(1)}>{zoom===1?'适屏':zoom+'×'}</button>
 <button type="button" aria-label="放大" disabled={zoom>=5} onClick={()=>setZoom(zoom+.5)}>＋</button>
 </div>
 <div className="zoom-stage" ref={stage}>
 <img draggable={false} onPointerDown={e=>{
 const area=stage.current!
 gesture.current={x:e.clientX,y:e.clientY,left:area.scrollLeft,top:area.scrollTop,moved:false}
 if(zoom>1)e.currentTarget.setPointerCapture(e.pointerId)
 }} onPointerMove={e=>{
 if(zoom<=1||!e.currentTarget.hasPointerCapture(e.pointerId))return
 const g=gesture.current,dx=g.x-e.clientX,dy=g.y-e.clientY
 if(Math.abs(dx)+Math.abs(dy)>4)g.moved=true
 stage.current!.scrollTo(g.left+dx,g.top+dy)
 }} src={original||props.src} onLoad={e=>setRatio(e.currentTarget.naturalWidth/e.currentTarget.naturalHeight)} alt={props.alt} referrerPolicy="no-referrer" style={{maxWidth:zoom*100+'%',maxHeight:zoom*100+'%',width:'min('+zoom*100+'%, calc((100dvh - 68px) * '+zoom*ratio+'))',touchAction:zoom>1?'none':'auto',cursor:zoom===1?'zoom-in':'grab'}} onClick={()=>{if(!gesture.current.moved)setZoom(zoom===1?2:1)}}/>
 </div></dialog>,document.body)}</>
}
