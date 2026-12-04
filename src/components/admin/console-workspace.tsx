"use client";
import * as React from "react";
import {LayoutDashboard,ShoppingBag,Truck,Package,Warehouse,Users,RotateCcw,Headset,Star,Ticket,ChartNoAxesCombined,Wallet,Receipt,FileText,ShieldCheck,History,Settings,Mail,Menu,Search,LogOut,ChevronRight} from "lucide-react";
import {Button} from "@/components/ui/button";
import {Input} from "@/components/ui/input";
import {toast} from "sonner";
const icons={"logistics-insights":Truck,"finance-insights":Wallet,"sales-intelligence":ChartNoAxesCombined,"website-content":FileText,"bundle-plans":Package,"bulk-prices":Receipt,overview:LayoutDashboard,orders:ShoppingBag,fulfilment:Truck,products:Package,inventory:Warehouse,"inventory-intelligence":Warehouse,campaigns:Ticket,profitability:ChartNoAxesCombined,customers:Users,returns:RotateCcw,tickets:Headset,reviews:Star,coupons:Ticket,reports:ChartNoAxesCombined,payments:Wallet,refunds:Receipt,"tax-docs":FileText,users:ShieldCheck,audit:History,settings:Settings,"email-outbox":Mail};
type Entry={id:string;label:string;module:string;group:string;node:React.ReactNode};
export function ConsoleWorkspace({entries,active,version,name,role,onNavigate,onLogout}:{entries:Entry[];active:string;version:number;name:string;role:string;onNavigate:(id:string,status?:string,query?:string)=>void;onLogout:()=>Promise<void>}){
 const [expanded,setExpanded]=React.useState(true),[mobile,setMobile]=React.useState(false),[search,setSearch]=React.useState("");
 const current=entries.find(e=>e.id===active)??entries[0];
 const groups=[...new Set(entries.map(e=>e.group))];
 const canSearch=entries.some(e=>e.id==="orders");
 if(!current)return <p>No workspace access. Contact the administrator.</p>;
 const go=(id:string)=>{onNavigate(id);setMobile(false);};
 const searchOrders=(e:React.FormEvent)=>{e.preventDefault();if(search.trim()){onNavigate("orders","all",search.trim());setMobile(false);}};
 return <div className="flex min-w-0 items-start gap-3 lg:gap-4">
  <aside aria-label="Business navigation" className={`sticky top-[74px] max-h-[calc(100dvh-90px)] shrink-0 overflow-y-auto rounded-lg border border-[#dce4e2] bg-white p-2 text-[#244638] ${expanded?"lg:w-60":"lg:w-14"} ${mobile?"fixed left-3 top-[74px] z-50 block w-56 shadow-xl lg:sticky lg:left-auto lg:shadow-none":"hidden lg:block"}`}>
    <div className="mb-2 flex items-center justify-between px-2 py-2"><span className={expanded?"text-[10px] font-bold uppercase tracking-[.19em] text-[#405c4a]":"sr-only"}>Business workspace</span><Button aria-label="Toggle sidebar" size="icon" variant="ghost" className="hidden h-7 w-7 lg:inline-flex" onClick={()=>setExpanded(v=>!v)}><Menu className="h-4 w-4"/></Button></div>
    {groups.map(group=><section key={group} className="mb-3"><p className={expanded?"px-2 pb-1 text-[10px] font-semibold uppercase tracking-wider text-[#405c4a]":"sr-only"}>{group}</p>{entries.filter(e=>e.group===group).map(e=>{const Icon=icons[e.id as keyof typeof icons]??FileText;return <button key={e.id} type="button" title={e.label} aria-current={current.id===e.id?"page":undefined} onClick={()=>go(e.id)} className={`flex w-full items-center gap-2 rounded-md px-2 py-2 text-left text-[13px] leading-snug transition-colors ${current.id===e.id?"bg-[#dcece9] font-semibold text-[#193d30] border-l-2 border-[#176b62]":"hover:bg-white"}`}><Icon className="h-4 w-4 shrink-0"/><span className={expanded?"min-w-0 whitespace-normal":"sr-only"}>{e.label}</span></button>})}</section>)}
  </aside>
  <div className="min-w-0 flex-1 space-y-3">
   <div className="flex flex-wrap items-center justify-between gap-3 lg:sticky lg:top-[74px] z-30 rounded-lg border bg-card px-3 py-2 shadow-sm">
    <div className="flex items-center gap-2"><Button size="icon" variant="outline" className="lg:hidden" aria-label="Open navigation" aria-expanded={mobile} onClick={()=>setMobile(v=>!v)}><Menu className="h-4 w-4"/></Button><p className="flex items-center gap-1 text-xs text-muted-foreground">{current.group}<ChevronRight className="h-3 w-3"/><span className="font-medium text-forest">{current.label}</span></p></div>
    {canSearch&&<form onSubmit={searchOrders} className="flex min-w-0 flex-1 items-center gap-1 sm:max-w-sm"><Input className="h-9" value={search} onChange={e=>setSearch(e.target.value)} placeholder="Find order, customer, phone or AWB" aria-label="Search orders"/><Button size="icon" variant="outline" type="submit" aria-label="Search" disabled={!search.trim()}><Search className="h-4 w-4"/></Button></form>}
    <div className="flex items-center gap-2"><div className="text-right"><p className="text-xs font-semibold">{name}</p><p className="text-[10px] text-muted-foreground">{role.replaceAll("_"," ")}</p></div><Button aria-label="Sign out" variant="outline" size="icon" onClick={()=>void onLogout().catch(()=>toast.error("Sign out failed; try again"))}><LogOut className="h-4 w-4"/></Button></div>
   </div>
   <div><p className="text-[11px] font-semibold uppercase tracking-[.17em] text-[#405c4a]">Dhara Business Console</p><h1 className="mt-1 text-xl font-semibold tracking-tight text-forest sm:text-2xl">{current.label}</h1></div>
   <section key={current.id+":"+version}>{current.node}</section>
  </div>
 </div>;
}
