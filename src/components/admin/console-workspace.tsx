"use client";
import * as React from "react";
import {LayoutDashboard,ShoppingBag,Truck,Package,Warehouse,Users,RotateCcw,Headset,Star,Ticket,ChartNoAxesCombined,Wallet,Receipt,FileText,ShieldCheck,History,Settings,Mail,Menu,Search,LogOut,ChevronRight,X,PanelLeftClose,PanelLeftOpen} from "lucide-react";
import {Button} from "@/components/ui/button";
import {Input} from "@/components/ui/input";
import {toast} from "sonner";
const icons={"logistics-insights":Truck,"finance-insights":Wallet,"financial-management":Wallet,"sales-intelligence":ChartNoAxesCombined,"sales-advanced":ChartNoAxesCombined,"website-content":FileText,"bundle-plans":Package,"bulk-prices":Receipt,overview:LayoutDashboard,"executive-report":ChartNoAxesCombined,orders:ShoppingBag,fulfilment:Truck,products:Package,"catalogue-management":Package,inventory:Warehouse,"inventory-intelligence":Warehouse,"supply-chain":Warehouse,campaigns:Ticket,"marketing-intelligence":ChartNoAxesCombined,"promotion-rules":Ticket,profitability:ChartNoAxesCombined,customers:Users,"crm-intelligence":Users,returns:RotateCcw,tickets:Headset,reviews:Star,coupons:Ticket,"coupon-intelligence":Ticket,reports:ChartNoAxesCombined,payments:Wallet,refunds:Receipt,"tax-docs":FileText,users:ShieldCheck,"staff-governance":ShieldCheck,audit:History,settings:Settings,"email-outbox":Mail};
type Entry={id:string;label:string;module:string;group:string;node:React.ReactNode};
export function ConsoleWorkspace({entries,active,version,name,role,onNavigate,onLogout}:{entries:Entry[];active:string;version:number;name:string;role:string;onNavigate:(id:string,status?:string,query?:string)=>void;onLogout:()=>Promise<void>}){
 const [expanded,setExpanded]=React.useState(true),[mobile,setMobile]=React.useState(false),[search,setSearch]=React.useState(""),[moduleQuery,setModuleQuery]=React.useState("");
 const menuButton=React.useRef<HTMLButtonElement>(null);
 React.useEffect(()=>{if(!mobile)return;function escape(e:KeyboardEvent){if(e.key==="Escape"){setMobile(false);menuButton.current?.focus();}}window.addEventListener("keydown",escape);return()=>window.removeEventListener("keydown",escape);},[mobile]);
 const current=entries.find(e=>e.id===active)??entries[0];
 const groups=["Workspace","Commerce","Growth","Customer experience","Finance","Administration"].filter(g=>entries.some(e=>e.group===g));
 const visible=entries.filter(e=>!moduleQuery.trim()||`${e.label} ${e.group}`.toLowerCase().includes(moduleQuery.trim().toLowerCase()));
 const canSearch=entries.some(e=>e.id==="orders");
 if(!current)return <p>No workspace access. Contact the administrator.</p>;
 const go=(id:string)=>{onNavigate(id);setMobile(false);setModuleQuery("");window.scrollTo({top:0,behavior:"instant"});};
 const searchOrders=(e:React.FormEvent)=>{e.preventDefault();if(search.trim()){onNavigate("orders","all",search.trim());setMobile(false);setModuleQuery("");window.scrollTo({top:0,behavior:"instant"});}};
 return <div className="flex min-w-0 items-start gap-3 lg:gap-5">
  {mobile&&<button type="button" aria-label="Close navigation overlay" className="fixed inset-0 z-40 bg-slate-950/40 lg:hidden" onClick={()=>{setMobile(false);menuButton.current?.focus();}}/>}
  <aside aria-label="Business navigation" className={`lg:sticky lg:top-[76px] max-h-[calc(100dvh-92px)] shrink-0 overflow-y-auto rounded-xl border bg-card p-2 text-foreground ${expanded?"lg:w-60":"lg:w-16"} ${mobile?"fixed left-3 top-3 z-50 block w-[min(18rem,calc(100vw-24px))] max-h-[calc(100dvh-24px)] shadow-xl lg:sticky lg:left-auto lg:shadow-none":"hidden lg:block"}`}>
    <div className="mb-2 flex items-center justify-between gap-1 px-2 py-2"><span className={expanded||mobile?"text-xs font-semibold text-forest":"sr-only"}>Workspaces</span><Button aria-label="Close navigation" size="icon" variant="ghost" className="lg:hidden h-8 w-8" onClick={()=>{setMobile(false);menuButton.current?.focus();}}><X className="h-4 w-4"/></Button><Button aria-label="Toggle sidebar" aria-expanded={expanded} size="icon" variant="ghost" className="hidden h-8 w-8 lg:inline-flex" onClick={()=>{setExpanded(v=>!v);setModuleQuery("");}}>{expanded?<PanelLeftClose className="h-4 w-4"/>:<PanelLeftOpen className="h-4 w-4"/>}</Button></div>{(expanded||mobile)&&<div className="mb-3 px-1"><Input aria-label="Find workspace" placeholder="Find workspace…" className="h-8 text-xs" value={moduleQuery} onChange={e=>setModuleQuery(e.target.value)}/></div>}
    {groups.filter(group=>visible.some(e=>e.group===group)).map(group=><section key={group} className="mb-3"><p className={expanded||mobile?"px-2 pb-1 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground":"sr-only"}>{group}</p>{visible.filter(e=>e.group===group).map(e=>{const Icon=icons[e.id as keyof typeof icons]??FileText;return <button key={e.id} type="button" title={e.label} aria-current={current.id===e.id?"page":undefined} onClick={()=>go(e.id)} className={`flex min-h-9 w-full items-center gap-2 rounded-md border-l-2 border-transparent px-2 py-2 text-left text-[13px] leading-snug transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 ${current.id===e.id?"bg-[#e5f2ed] font-semibold text-[#14523f] !border-[#187a60]":"text-slate-700 hover:bg-secondary"}`}><Icon className="h-4 w-4 shrink-0"/><span className={expanded||mobile?"min-w-0 whitespace-normal":"sr-only"}>{e.label}</span></button>})}</section>)}
    {!visible.length&&<p className="px-2 py-3 text-xs text-muted-foreground">No matching workspaces.</p>}
  </aside>
  <div className="min-w-0 flex-1 space-y-3">
   <div className="flex flex-wrap items-center justify-between gap-3 lg:sticky lg:top-[76px] z-30 rounded-lg border bg-card px-3 py-2">
    <div className="flex items-center gap-2"><Button ref={menuButton} size="icon" variant="outline" className="lg:hidden" aria-label="Open navigation" aria-expanded={mobile} onClick={()=>setMobile(v=>!v)}><Menu className="h-4 w-4"/></Button><p className="flex items-center gap-1 text-xs text-muted-foreground">{current.group}<ChevronRight className="h-3 w-3"/><span className="font-medium text-forest">{current.label}</span></p></div>
    {canSearch&&<form onSubmit={searchOrders} className="flex min-w-0 flex-1 items-center gap-1 sm:max-w-sm"><Input className="h-9" value={search} onChange={e=>setSearch(e.target.value)} placeholder="Find order, customer, phone or AWB" aria-label="Search orders"/><Button size="icon" variant="outline" type="submit" aria-label="Search" disabled={!search.trim()}><Search className="h-4 w-4"/></Button></form>}
    <div className="flex items-center gap-2"><div className="text-right"><p className="text-xs font-semibold">{name}</p><p className="text-[10px] text-muted-foreground">{role.replaceAll("_"," ")}</p></div><Button aria-label="Sign out" variant="outline" size="icon" onClick={()=>void onLogout().catch(()=>toast.error("Sign out failed; try again"))}><LogOut className="h-4 w-4"/></Button></div>
   </div>
   <div className="flex flex-wrap items-baseline justify-between gap-2 py-1"><h1 className="text-xl font-semibold tracking-tight text-forest sm:text-2xl">{current.id==="overview"?"Executive overview":current.label}</h1><span className="text-xs text-muted-foreground">{role==="SAMPLE"?"Sample workspace":"Business workspace"}</span></div>
   <section key={current.id+":"+version}>{current.node}</section>
  </div>
 </div>;
}
