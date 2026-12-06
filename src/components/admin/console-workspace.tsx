"use client";
import * as React from "react";
import {LayoutDashboard,ShoppingBag,Truck,Package,Warehouse,Users,RotateCcw,Headset,Star,Ticket,ChartNoAxesCombined,Wallet,Receipt,FileText,ShieldCheck,History,Settings,Mail,Menu,Search,LogOut,ChevronRight,X,PanelLeftClose,PanelLeftOpen} from "lucide-react";
import {Button} from "@/components/ui/button";
import {Input} from "@/components/ui/input";
import {toast} from "sonner";
const icons={"logistics-insights":Truck,"finance-insights":Wallet,"financial-management":Wallet,"sales-intelligence":ChartNoAxesCombined,"sales-advanced":ChartNoAxesCombined,"website-content":FileText,"bundle-plans":Package,"bulk-prices":Receipt,overview:LayoutDashboard,"executive-report":ChartNoAxesCombined,orders:ShoppingBag,fulfilment:Truck,products:Package,"catalogue-management":Package,inventory:Warehouse,"inventory-intelligence":Warehouse,campaigns:Ticket,"marketing-intelligence":ChartNoAxesCombined,"promotion-rules":Ticket,profitability:ChartNoAxesCombined,customers:Users,"crm-intelligence":Users,returns:RotateCcw,tickets:Headset,reviews:Star,coupons:Ticket,"coupon-intelligence":Ticket,reports:ChartNoAxesCombined,payments:Wallet,refunds:Receipt,"tax-docs":FileText,users:ShieldCheck,"staff-governance":ShieldCheck,audit:History,settings:Settings,"email-outbox":Mail};
type Entry={id:string;label:string;module:string;group:string;node:React.ReactNode};
const retailSections=[
 {label:"Dashboard",icon:LayoutDashboard,ids:["overview"]},
 {label:"Orders & Delivery",icon:ShoppingBag,ids:["orders","fulfilment","logistics-insights"]},
 {label:"Products & Inventory",icon:Package,ids:["products","inventory","catalogue-management","bulk-prices","inventory-intelligence"]},
 {label:"Bundles & Offers",icon:Ticket,ids:["bundle-plans","coupons","promotion-rules","coupon-intelligence","campaigns"]},
 {label:"Customers",icon:Users,ids:["customers","returns","tickets","reviews","crm-intelligence"]},
 {label:"Finance",icon:Wallet,ids:["payments","refunds","financial-management","profitability","finance-insights","tax-docs"]},
 {label:"Reports & Analytics",icon:ChartNoAxesCombined,ids:["reports","executive-report","sales-intelligence","sales-advanced"]},
 {label:"Website Management",icon:FileText,ids:["website-content","marketing-intelligence"]},
 {label:"Employees & Access",icon:ShieldCheck,ids:["users","staff-governance","audit"]},
 {label:"Store Settings",icon:Settings,ids:["settings","email-outbox"]},
];
const viewLabels:Record<string,string>={"overview":"Overview","orders":"All orders","fulfilment":"Pack & dispatch","logistics-insights":"Delivery analytics","products":"Products & packs","inventory":"Online stock","catalogue-management":"Categories & import","bulk-prices":"Bulk pricing","inventory-intelligence":"Stock analytics","bundle-plans":"Bundles","coupons":"Coupons","promotion-rules":"Promotions","coupon-intelligence":"Offer analytics","campaigns":"Campaigns","customers":"Customer records","returns":"Returns","tickets":"Support","reviews":"Reviews","crm-intelligence":"Customer analytics","payments":"Payments","refunds":"Refunds","financial-management":"Cashbook","profitability":"Margins & expenses","finance-insights":"Finance analytics","tax-docs":"GST records","reports":"Reports & export","executive-report":"Executive reports","sales-intelligence":"Sales analytics","sales-advanced":"Retention analytics","website-content":"Content & banners","marketing-intelligence":"Marketing & SEO","users":"Employees","staff-governance":"Access governance","audit":"Audit history","settings":"Store configuration","email-outbox":"Email delivery"};
function retailGroup(entry:Entry){return retailSections.find(s=>s.ids.includes(entry.id))?.label??entry.group;}

export function ConsoleWorkspace({entries,active,version,name,role,onNavigate,onLogout}:{entries:Entry[];active:string;version:number;name:string;role:string;onNavigate:(id:string,status?:string,query?:string)=>void;onLogout:()=>Promise<void>}){
 const [expanded,setExpanded]=React.useState(true),[mobile,setMobile]=React.useState(false),[search,setSearch]=React.useState(""),[moduleQuery,setModuleQuery]=React.useState("");
 const [pinned,setPinned]=React.useState<string[]>([]),[recent,setRecent]=React.useState<string[]>([]);
 const menuButton=React.useRef<HTMLButtonElement>(null),heading=React.useRef<HTMLHeadingElement>(null);
 const focusHeading=React.useRef(false);
 React.useEffect(()=>{if(!mobile)return;function escape(e:KeyboardEvent){if(e.key==="Escape"){setMobile(false);menuButton.current?.focus();}}window.addEventListener("keydown",escape);return()=>window.removeEventListener("keydown",escape);},[mobile]);
 const current=entries.find(e=>e.id===active)??entries[0];
 const currentGroup=current?retailGroup(current):"";
 const groups=[...retailSections.map(s=>s.label),...new Set(entries.map(retailGroup).filter(g=>!retailSections.some(s=>s.label===g)))].filter(g=>entries.some(e=>retailGroup(e)===g));
 const visible=entries.filter(e=>!moduleQuery.trim()||`${e.label} ${retailGroup(e)}`.toLowerCase().includes(moduleQuery.trim().toLowerCase()));
 const sectionEntries=entries.filter(e=>retailGroup(e)===currentGroup).sort((a,b)=>{const ids=retailSections.find(s=>s.label===currentGroup)?.ids??[];return ids.indexOf(a.id)-ids.indexOf(b.id);});
 const canSearch=entries.some(e=>e.id==="orders");
 const shortcuts=(ids:string[])=>ids.flatMap(id=>{const e=visible.find(e=>e.id===id);return e?[e]:[];});
 const pinnedEntries=shortcuts(pinned),recentEntries=shortcuts(recent.filter(id=>!pinned.includes(id)&&id!==current?.id));
 React.useEffect(()=>{if(focusHeading.current){focusHeading.current=false;heading.current?.focus({preventScroll:true});}},[active,version]);
 if(!current)return <p>No workspace access. Contact the administrator.</p>;
 const go=(id:string)=>{if(!entries.some(e=>e.id===id))return;if(id!==current.id)setRecent(old=>[current.id,...old.filter(x=>x!==current.id)].slice(0,5));focusHeading.current=true;onNavigate(id);setMobile(false);setModuleQuery("");window.scrollTo({top:0,behavior:"instant"});};
 const searchOrders=(e:React.FormEvent)=>{e.preventDefault();if(search.trim()){onNavigate("orders","all",search.trim());setMobile(false);setModuleQuery("");window.scrollTo({top:0,behavior:"instant"});}};
 return <div className="rd15-workspace flex min-w-0 items-start gap-3 lg:gap-5">
  {mobile&&<button type="button" aria-label="Close navigation overlay" className="fixed inset-0 z-40 bg-slate-950/40 lg:hidden" onClick={()=>{setMobile(false);menuButton.current?.focus();}}/>}
  <aside aria-label="Business navigation" className={`rd15-navigation lg:sticky lg:top-[76px] max-h-[calc(100dvh-92px)] shrink-0 overflow-y-auto rounded-xl border bg-card p-2 text-foreground ${expanded?"lg:w-60":"lg:w-16"} ${mobile?"fixed left-3 top-3 z-50 block w-[min(18rem,calc(100vw-24px))] max-h-[calc(100dvh-24px)] shadow-xl lg:sticky lg:left-auto lg:shadow-none":"hidden lg:block"}`}>
    <div className="mb-2 flex items-center justify-between gap-1 px-2 py-2"><span className={expanded||mobile?"text-xs font-semibold text-forest":"sr-only"}>Store management</span><Button aria-label="Close navigation" size="icon" variant="ghost" className="lg:hidden h-8 w-8" onClick={()=>{setMobile(false);menuButton.current?.focus();}}><X className="h-4 w-4"/></Button><Button aria-label="Toggle sidebar" aria-expanded={expanded} size="icon" variant="ghost" className="hidden h-8 w-8 lg:inline-flex" onClick={()=>{setExpanded(v=>!v);setModuleQuery("");}}>{expanded?<PanelLeftClose className="h-4 w-4"/>:<PanelLeftOpen className="h-4 w-4"/>}</Button></div>{(expanded||mobile)&&<div className="mb-3 px-1"><Input aria-label="Find workspace" placeholder="Find workspace…" className="h-8 text-xs" value={moduleQuery} onChange={e=>setModuleQuery(e.target.value)}/></div>}
    {(expanded||mobile)&&<div className="mb-3 space-y-3 border-b pb-2">{[["Pinned workspaces",pinnedEntries],["Recent workspaces",recentEntries]].map(([label,list])=>{const rows=list as Entry[];return rows.length>0?<section key={String(label)} aria-label={String(label)}><p className="px-2 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">{String(label)}</p>{rows.map(e=><button key={e.id} type="button" onClick={()=>go(e.id)} className="min-h-11 w-full rounded-md px-2 text-left text-xs font-medium hover:bg-secondary" aria-label={"Open "+e.label+" from "+String(label).toLowerCase()}>{e.label}</button>)}</section>:null;})}</div>}
    {groups.filter(group=>visible.some(e=>retailGroup(e)===group)).map(group=>{
      const section=retailSections.find(s=>s.label===group),GroupIcon=section?.icon??FileText;
      const searching=Boolean(moduleQuery.trim());
      const items=visible.filter(e=>retailGroup(e)===group).sort((a,b)=>(section?.ids.indexOf(a.id)??0)-(section?.ids.indexOf(b.id)??0));
      return <section key={group} className="mb-1" aria-label={group}>
        <button type="button" data-retail-section title={group} aria-current={currentGroup===group?"page":undefined} aria-label={group} onClick={()=>{const first=items[0];if(first)go(first.id);}} className={`flex min-h-11 w-full items-center gap-2 rounded-md px-2 py-2 text-left text-sm font-semibold hover:bg-secondary ${currentGroup===group?"bg-[#e5f2ed] text-[#14523f]":"text-foreground"}`}><GroupIcon className="h-4 w-4 shrink-0"/><span className={expanded||mobile?"flex-1 min-w-0":"sr-only"}>{group}</span>{(expanded||mobile)&&<ChevronRight aria-hidden="true" className="h-3 w-3 shrink-0"/>}</button>
        {searching&&(expanded||mobile)&&<div className="ml-2 border-l pl-1">{items.map(e=>{const Icon=icons[e.id as keyof typeof icons]??FileText;return <button key={e.id} type="button" title={e.label} aria-current={current.id===e.id?"page":undefined} onClick={()=>go(e.id)} className={`flex min-h-9 w-full items-center gap-2 rounded-md border-l-2 border-transparent px-2 py-2 text-left text-[13px] leading-snug transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 ${current.id===e.id?"bg-[#e5f2ed] font-semibold text-[#14523f] !border-[#187a60]":"text-slate-700 hover:bg-secondary"}`}><Icon className="h-4 w-4 shrink-0"/><span className={expanded||mobile?"min-w-0 whitespace-normal":"sr-only"}>{e.label}</span></button>})}</div>}
      </section>;
    })}
    {!visible.length&&<p className="px-2 py-3 text-xs text-muted-foreground">No matching workspaces.</p>}
  </aside>
  <div className="rd15-main min-w-0 flex-1 space-y-3">
   <div className="rd15-toolbar flex flex-wrap items-center justify-between gap-3 lg:sticky lg:top-[76px] z-30 rounded-lg border bg-card px-3 py-2">
    <div className="flex min-w-0 items-center gap-2"><Button ref={menuButton} size="icon" variant="outline" className="lg:hidden" aria-label="Open navigation" aria-expanded={mobile} onClick={()=>setMobile(v=>!v)}><Menu className="h-4 w-4"/></Button><p className="flex min-w-0 flex-wrap items-center gap-1 text-xs text-muted-foreground">{currentGroup}<ChevronRight className="h-3 w-3"/><span className="font-medium text-forest">{current.label}</span></p></div>
    {canSearch&&<form onSubmit={searchOrders} className="flex min-w-0 flex-1 items-center gap-1 sm:max-w-sm"><Input className="h-9" value={search} onChange={e=>setSearch(e.target.value)} placeholder="Find order, customer, phone or AWB" aria-label="Search orders"/><Button size="icon" variant="outline" type="submit" aria-label="Search" disabled={!search.trim()}><Search className="h-4 w-4"/></Button></form>}
    <div className="flex items-center gap-2"><div className="text-right"><p className="text-xs font-semibold">{name}</p><p className="text-[10px] text-muted-foreground">{role.replaceAll("_"," ")}</p></div><Button aria-label="Sign out" variant="outline" size="icon" onClick={()=>void onLogout().catch(()=>toast.error("Sign out failed; try again"))}><LogOut className="h-4 w-4"/></Button></div>
   </div>
   <div className="rd15-heading flex flex-wrap items-baseline justify-between gap-2 py-3"><h1 ref={heading} tabIndex={-1} className="text-xl font-semibold tracking-tight text-forest sm:text-2xl">{current.id==="overview"?"Executive overview":current.label}</h1><div className="flex flex-wrap items-center gap-2"><Button size="sm" variant="outline" aria-pressed={pinned.includes(current.id)} onClick={()=>setPinned(old=>old.includes(current.id)?old.filter(id=>id!==current.id):[current.id,...old].slice(0,8))}><Star className={"h-4 w-4 "+(pinned.includes(current.id)?"fill-current":"")} aria-hidden="true"/>{pinned.includes(current.id)?"Unpin workspace":"Pin workspace"}</Button><span className="text-xs text-muted-foreground">{role==="SAMPLE"?"Sample workspace":"Business workspace"}</span></div></div>
   {sectionEntries.length>1&&<nav aria-label="Section views" className="flex flex-wrap gap-2 rounded-lg border bg-card p-2">{sectionEntries.map(e=><button key={e.id} type="button" aria-label={"Open "+e.label+" in "+currentGroup} aria-current={current.id===e.id?"page":undefined} onClick={()=>go(e.id)} className={`min-h-10 rounded-md px-3 py-2 text-xs font-medium focus-visible:outline-2 focus-visible:outline-offset-2 ${current.id===e.id?"bg-[#14523f] text-white":"text-foreground hover:bg-secondary"}`}>{viewLabels[e.id]??e.label}</button>)}</nav>}
   <section className="rd15-content min-w-0" key={current.id+":"+version}>{current.node}</section>
  </div>
 </div>;
}
