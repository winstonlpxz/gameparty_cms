import {PNG} from 'pngjs'
import {readFileSync,writeFileSync,mkdirSync} from 'node:fs'
import path from 'node:path'

export function thumbnail(root,name,limit=96){
 const dir=path.join(root,'thumb'+limit),file=path.join(dir,name)
 try{return readFileSync(file)}catch(e){if(e.code!=='ENOENT')throw e}
 const {width:w,height:h,data}=PNG.sync.read(readFileSync(path.join(root,'media',name)))
 const scale=Math.min(1,limit/Math.max(w,h))
 const width=Math.max(1,Math.round(w*scale)),height=Math.max(1,Math.round(h*scale))
 const out=new PNG({width,height})
 for(let y=0;y<height;y++)for(let x=0;x<width;x++){
   let r=0,g=0,b=0,a=0,n=0
   const bottom=Math.floor((y+1)*h/height),right=Math.floor((x+1)*w/width)
   for(let j=Math.floor(y*h/height);j<bottom;j++)for(let i=Math.floor(x*w/width);i<right;i++){
     const k=(j*w+i)*4,alpha=data[k+3]
     r+=data[k]*alpha;g+=data[k+1]*alpha;b+=data[k+2]*alpha;a+=alpha;n++
   }
   out.data.set([r/(a||1),g/(a||1),b/(a||1),Math.round(a/n)],4*(y*width+x))
 }
 const bytes=PNG.sync.write(out)
 mkdirSync(dir,{recursive:true})
 writeFileSync(file,bytes,{mode:0o600})
 return bytes
}
