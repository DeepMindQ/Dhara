import type {ReactNode} from "react";
export function Sparkline({values,label}:{values:number[];label:string}){
 if(!values.length)return null;
 const low=Math.min(0,...values),high=Math.max(0,...values),range=high-low||1;
 const points=values.map((v,i)=>((i/(Math.max(1,values.length-1)))*100).toFixed(2)+","+(22-(v-low)/range*20).toFixed(2)).join(" ");
 return <svg role="img" aria-label={label} viewBox="0 0 100 24" preserveAspectRatio="none" className="mt-2 h-7 w-full"><path d={"M0 "+(22-(0-low)/range*20)+" H100"} stroke="#cbd5e1" strokeWidth=".6" fill="none"/><polyline points={points} stroke="#176b62" strokeWidth="1.8" fill="none" vectorEffect="non-scaling-stroke"/></svg>;
}
export function HeatCell({value,max,children,warning=false}:{value:number|null;max:number;children:ReactNode;warning?:boolean}){
 const ratio=value===null||max<=0?0:Math.max(0,Math.min(1,Math.abs(value)/max));
 return <td className="rd15-heat-cell border p-2 text-center tabular-nums" style={{backgroundColor:value===null?"transparent":ratio===0?"#f8fafc":warning?"rgba(183,134,62,"+(0.12+ratio*.40)+")":"rgba(23,107,98,"+(0.08+ratio*.34)+")"}}>{children}</td>;
}
export function HeatLegend({label}:{label:string}){
 return <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground"><span>{label}</span><span className="inline-flex items-center gap-1">Low {Array.from({length:5},(_,i)=><span key={i} className="h-3 w-5 rounded-sm border" style={{backgroundColor:"rgba(23,107,98,"+(0.08+i*.085)+")"}}/>)} High</span><span>— unavailable</span></div>;
}
