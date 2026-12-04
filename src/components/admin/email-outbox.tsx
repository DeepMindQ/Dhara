"use client";
import * as React from "react";
import {Button} from "@/components/ui/button";
import {api,StatusChip} from "./shared";
import {toast} from "sonner";
type Row={id:string;recipient:string;templateKey:string;status:string;attempts:number;lastError:string|null;providerId:string|null;createdAt:string};
export function EmailOutboxTab(){
 const [rows,setRows]=React.useState<Row[]>([]);
 const [counts,setCounts]=React.useState<{status:string;_count:{_all:number}}[]>([]);
 const load=React.useCallback(async()=>{const {ok,data}=await api<{rows:Row[];counts:typeof counts}>("/api/admin/email-outbox");if(ok){setRows(data.rows);setCounts(data.counts);}else toast.error("Unable to load delivery queue");},[]);
 React.useEffect(()=>{void load();},[load]);
 async function review(row:Row,action:string){const note=window.prompt("Record provider review evidence (at least 8 characters)");if(!note)return;const {ok,data}=await api<{error?:string}>("/api/admin/email-outbox",{method:"PATCH",headers:{"content-type":"application/json"},body:JSON.stringify({id:row.id,action,note})});if(ok){toast.success("Review saved");void load();}else toast.error(data.error??"Review failed");}
 return <div className="space-y-4"><div className="flex flex-wrap items-center gap-3"><h2 className="text-lg font-semibold">Email delivery queue</h2><Button variant="outline" onClick={()=>void load()}>Refresh</Button>{counts.map(c=><span key={c.status} className="text-sm">{c.status}: {c._count._all}</span>)}</div><p className="text-xs text-muted-foreground">Latest 100 messages. Inspect provider history before reviewing a failed send. Sent means accepted by the provider, not guaranteed inbox delivery.</p><div className="overflow-x-auto"><table className="w-full text-sm"><thead><tr><th>Message</th><th>Recipient</th><th>Status</th><th>Attempts</th><th>Review</th></tr></thead><tbody>{rows.map(r=><tr key={r.id} className="border-b"><td className="p-2">{r.templateKey}</td><td>{r.recipient}</td><td><StatusChip status={r.status}/><p className="text-xs">{r.lastError}</p></td><td>{r.attempts}</td><td>{r.status==="failed"&&<div className="flex gap-1"><Button size="sm" variant="outline" onClick={()=>void review(r,"retry")}>Retry</Button><Button size="sm" variant="outline" onClick={()=>void review(r,"acknowledge")}>Review & close</Button></div>}</td></tr>)}</tbody></table></div></div>;
}
