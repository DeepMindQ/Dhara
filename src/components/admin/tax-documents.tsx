"use client";
import * as React from "react";
import {Button} from "@/components/ui/button";
import {Textarea} from "@/components/ui/textarea";
import {api} from "./shared";
import {toast} from "sonner";
const blank={kind:"invoice",orderNo:"",number:"",issuedOn:"",supplierName:"",supplierAddress:"",supplierGstin:"",recipientName:"",recipientAddress:"",placeOfSupply:"",reverseCharge:false,reviewReference:"",externalIssueConfirmed:false,externalComplianceConfirmed:false,lines:[{description:"",hsn:"",quantity:1,unit:"NOS",taxablePaise:0,rate:0,cgstPaise:0,sgstPaise:0,igstPaise:0}]};
type Doc={id:string;orderId:string;kind:string;number:string;financialYear:string;issuedOn:string};
export function TaxDocumentsTab(){
 const [rows,setRows]=React.useState<Doc[]>([]),[draft,setDraft]=React.useState(JSON.stringify(blank,null,2)),[busy,setBusy]=React.useState(false);
 const load=React.useCallback(async()=>{const {ok,data}=await api<{documents:Doc[]}>("/api/admin/tax-documents");if(ok)setRows(data.documents);else toast.error("Finance access required");},[]);
 React.useEffect(()=>{void load();},[load]);
 async function save(){let payload;try{payload=JSON.parse(draft);}catch{toast.error("Invalid JSON");return;}setBusy(true);const {ok,data}=await api<{error?:string}>("/api/admin/tax-documents",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify(payload)});setBusy(false);if(ok){toast.success("Reviewed record saved");void load();}else toast.error(data.error??"Record rejected");}
 return <div className="space-y-4"><h2 className="text-lg font-semibold">Reviewed GST document register</h2><p className="text-sm text-muted-foreground">Import accountant-approved externally issued invoices or credit notes. Monetary fields are integer paise. No statutory document is issued here automatically. Credit notes require kind credit_note and the completed internal refundId. Confirm both review flags only after actual external review and issuance.</p><Textarea className="min-h-[320px] font-mono text-xs" value={draft} onChange={e=>setDraft(e.target.value)}/><Button disabled={busy} onClick={()=>void save()}>Register verified document</Button><div className="space-y-2">{rows.map(r=><div key={r.id} className="flex flex-wrap justify-between gap-2 border-b p-2 text-sm"><span>{r.kind} · {r.number} · {r.financialYear}</span><a className="underline" href={"/api/orders/"+r.orderId+"/tax-document?document="+r.id} target="_blank" rel="noreferrer">Print record copy</a></div>)}</div></div>;
}
