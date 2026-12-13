import {createContext,useContext,useEffect,useState} from 'react'
import type {ReactNode} from 'react'
import Icon from './Icon'
import './theme.css'
type Theme='light'|'dark'
const ThemeContext=createContext<{theme:Theme;toggle:()=>void}>({theme:'light',toggle:()=>{}})
export function ThemeProvider({children}:{children:ReactNode}){
 const [theme,setTheme]=useState<Theme>(()=>document.documentElement.dataset.theme==='dark'?'dark':'light')
 useEffect(()=>{document.documentElement.dataset.theme=theme;document.querySelector('meta[name="color-scheme"]')?.setAttribute('content',theme);document.querySelector('meta[name="theme-color"]')?.setAttribute('content',theme==='dark'?'#0c1018':'#f5f7fb');try{localStorage.setItem('gameparty-theme',theme)}catch{/* Preference remains usable when site storage is unavailable. */}},[theme])
 useEffect(()=>{const sync=(e:StorageEvent)=>{if(e.key==='gameparty-theme')setTheme(e.newValue==='dark'?'dark':'light')};window.addEventListener('storage',sync);return()=>window.removeEventListener('storage',sync)},[])
 return <ThemeContext value={{theme,toggle:()=>setTheme(t=>t==='light'?'dark':'light')}}>{children}</ThemeContext>
}
export function ThemeToggle(){const {theme,toggle}=useContext(ThemeContext);return <button className="theme-toggle" type="button" onClick={toggle} aria-label={theme==='light'?'切换深色主题':'切换浅色主题'} title={theme==='light'?'切换深色主题':'切换浅色主题'}><Icon name={theme==='light'?'moon':'sun'} size={16}/><span>{theme==='light'?'深色':'浅色'}</span></button>}
