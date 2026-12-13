export async function api<T>(path:string,method='GET',body?:unknown,csrf?:string):Promise<T>{
 const r=await fetch(path,{method,headers:method==='GET'?{}:{'Content-Type':'application/json','X-CSRF-Token':csrf||''},body:body===undefined?undefined:JSON.stringify(body)});
 const d=await r.json();if(r.status===401)window.dispatchEvent(new Event('auth-expired'));if(!r.ok)throw Error(d.error||'请求失败。');return d;
}
export function downloadJson(data:unknown,name:string){const u=URL.createObjectURL(new Blob([JSON.stringify(data,null,2)],{type:'application/json'}));const a=document.createElement('a');a.href=u;a.download=name;a.click();URL.revokeObjectURL(u)}
