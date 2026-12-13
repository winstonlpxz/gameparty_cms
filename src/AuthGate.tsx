import { useEffect, useState } from 'react'
import type { ReactNode, SubmitEvent } from 'react'
import './App.css'
import Icon from './Icon'
import {ThemeToggle} from './Theme'
export default function AuthGate({children}:{children:ReactNode}) {
 const [authenticated,setAuthenticated]=useState<boolean|null>(null),[password,setPassword]=useState(''),[visible,setVisible]=useState(false),[error,setError]=useState(''),[busy,setBusy]=useState(false)
 useEffect(()=>{const abort=new AbortController();fetch('/api/auth/session',{signal:abort.signal}).then(async r=>{if(!r.ok)throw Error('无法连接服务，请重试。');return r.json()}).then(d=>setAuthenticated(d.authenticated)).catch(e=>{if(e.name!=='AbortError'){setAuthenticated(false);setError(e.message)}});return()=>abort.abort()},[])
 useEffect(()=>{const expired=()=>{setAuthenticated(false);setPassword('');setError('登录已过期，请重新登录。')};window.addEventListener('auth-expired',expired);return()=>window.removeEventListener('auth-expired',expired)},[])
 async function login(e:SubmitEvent<HTMLFormElement>){e.preventDefault();setBusy(true);setError('');try{const r=await fetch('/api/auth/login',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({password})});const d=await r.json();if(!r.ok)throw Error(d.error);setPassword('');setAuthenticated(true)}catch(e){setError(e instanceof Error?e.message:'登录失败，请重试。')}finally{setBusy(false)}}
 if(authenticated===null)return <main className="auth-page"><p role="status">正在加载…</p></main>
 if(authenticated)return children
 return <main className="auth-page"><div className="auth-theme"><ThemeToggle/></div><section className="auth-panel"><div className="brand-symbol"><Icon name="gamepad" size={26}/></div><h1 id="login-title">登录局友团</h1><form action="/api/auth/login" method="post" aria-labelledby="login-title" onSubmit={login}><label className="field" htmlFor="entry-password">入口密码<input id="entry-password" name="password" type={visible?'text':'password'} autoComplete="current-password" autoCorrect="off" autoCapitalize="none" spellCheck={false} enterKeyHint="go" required maxLength={1024} value={password} onChange={e=>{setPassword(e.target.value);setError('')}} aria-describedby="login-error"/></label><div className="auth-actions"><button type="button" className="password-toggle" aria-pressed={visible} onClick={()=>setVisible(!visible)}>{visible?'隐藏密码':'显示密码'}</button><button className="primary" type="submit" disabled={busy}>{busy?'正在登录…':'登录'}</button></div><p id="login-error" role="alert" className="auth-error">{error}</p></form></section></main>
}
