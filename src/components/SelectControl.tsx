import {useId,useState} from 'react'
import * as Select from '@radix-ui/react-select'
import Icon from '../Icon'
import './controls.css'
export type SelectOption={value:string;label:string;disabled?:boolean}
type Props={id?:string;name?:string;label?:string;value:string;onValueChange:(value:string)=>void;options:SelectOption[];required?:boolean;disabled?:boolean}
const emptyValue='__gameparty_empty__'
// Native customizable select is preferred; Radix provides the same accessible surface on browsers without base-select.
// https://www.radix-ui.com/primitives/docs/components/select#content
export default function SelectControl({id,name,label,value,onValueChange,options,required,disabled}:Props){
 const generatedId=useId();const controlId=id||generatedId
 const [native]=useState(()=>typeof CSS!=='undefined'&&CSS.supports('appearance','base-select'))
 if(native||name==="players"||name==="type"||name==="workflow")return <select className="select-control native-select" data-ui-select="native" id={controlId} name={name} aria-label={label} title={options.find(o=>o.value===value)?.label} value={value} onChange={e=>onValueChange(e.target.value)} required={required} disabled={disabled}>{options.map(o=><option key={o.value} value={o.value} disabled={o.disabled}>{o.label}</option>)}</select>
 return <Select.Root name={name} value={value||emptyValue} onValueChange={v=>onValueChange(v===emptyValue?'':v)} required={required} disabled={disabled}><Select.Trigger id={controlId} className="select-control custom-select" data-ui-select="custom" aria-label={label} title={options.find(o=>o.value===value)?.label}><span className="select-value"><Select.Value/></span><Select.Icon className="select-chevron"><Icon name="chevron" size={14}/></Select.Icon></Select.Trigger><Select.Portal><Select.Content className="select-menu" position="popper" sideOffset={6} collisionPadding={12} align="start"><Select.ScrollUpButton className="select-scroll"><span aria-hidden="true">⌃</span></Select.ScrollUpButton><Select.Viewport className="select-viewport">{options.map(o=><Select.Item key={o.value} value={o.value||emptyValue} disabled={o.disabled} className="select-option"><Select.ItemText>{o.label}</Select.ItemText><Select.ItemIndicator className="select-check"><Icon name="check" size={15}/></Select.ItemIndicator></Select.Item>)}</Select.Viewport><Select.ScrollDownButton className="select-scroll"><Icon name="chevron" size={14}/></Select.ScrollDownButton></Select.Content></Select.Portal></Select.Root>
}
