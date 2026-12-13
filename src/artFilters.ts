import type {GameRecord} from './operations-types'
export const artFilters=[
 {value:'',label:'全部配图'},
 {value:'home',label:'缺少首页图'},
 {value:'detail',label:'缺少详情图'},
 {value:'both',label:'配图齐全'},
]
export function matchesArt(g:GameRecord,value:string){
 const {homepageImage:h,detailImage:d}=g.content
 return value==='home'?!h:value==='detail'?!d:value==='both'?!!h&&!!d:true
}
