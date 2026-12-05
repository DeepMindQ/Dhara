import {db} from "@/lib/db";
import {json,guarded,getSessionUser} from "@/lib/server/auth";
import {can} from "@/lib/server/roles";
import {validateTaxDocument,type TaxDocumentInput} from "@/lib/server/tax-document";
const esc=(s:unknown)=>String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]??c));
const money=(p:number)=>(p/100).toFixed(2);
export async function GET(req:Request,{params}:{params:Promise<{id:string}>}){
 return guarded(async()=>{
  const user=await getSessionUser();if(!user)return json({error:"Sign in required"},401);
  const {id}=await params;
  const order=await db.order.findFirst({where:{OR:[{id},{orderNo:id}]}});
  if(!order||(!can(user.role,"orders","view",user.staffAccess)&&order.userId!==user.id))return json({error:"Document not found"},404);
  const docId=new URL(req.url).searchParams.get("document");
  const doc=await db.taxDocument.findFirst({where:{orderId:order.id,...(docId?{id:docId}:{kind:"invoice"})}});
  if(!doc)return json({error:"Reviewed GST document unavailable"},404);
  const d=JSON.parse(doc.snapshot) as TaxDocumentInput,t=validateTaxDocument(d);
  const original=doc.originalDocumentId?await db.taxDocument.findUnique({where:{id:doc.originalDocumentId}}):null;
  const rows=d.lines.map(l=>"<tr><td>"+esc(l.description)+"</td><td>"+esc(l.hsn)+"</td><td>"+esc(l.quantity)+" "+esc(l.unit)+"</td><td>"+money(l.taxablePaise)+"</td><td>"+l.rate+"%</td><td>"+money(l.cgstPaise)+"</td><td>"+money(l.sgstPaise)+"</td><td>"+money(l.igstPaise)+"</td></tr>").join("");
  const html="<!doctype html><html><head><meta charset='utf-8'><title>GST document record</title><style>body{font:14px Arial;max-width:900px;margin:40px auto;color:#24352a}table{border-collapse:collapse;width:100%}td,th{border:1px solid #ccc;padding:8px;text-align:left}h1{border-bottom:3px solid #345b3a;padding-bottom:12px}</style></head><body><h1>"+(d.kind==="invoice"?"GST tax invoice — record copy":"GST credit note — record copy")+"</h1><p>Externally issued document. Refer to the accountant-approved signed original for statutory use.</p><p>Number "+esc(d.number)+" · Date "+esc(d.issuedOn)+" · Order "+esc(order.orderNo)+"</p><p>Supplier: "+esc(d.supplierName)+" · GSTIN "+esc(d.supplierGstin)+"<br>"+esc(d.supplierAddress)+"</p><p>Recipient: "+esc(d.recipientName)+" · "+esc(d.recipientGstin||"Unregistered")+"<br>"+esc(d.recipientAddress)+"</p><p>Place of supply state code: "+esc(d.placeOfSupply)+" · Reverse charge: No"+(original?" · Original "+esc(original.number)+" / "+esc(JSON.parse(original.snapshot).issuedOn):"")+"</p><table><thead><tr><th>Description</th><th>HSN</th><th>Quantity</th><th>Taxable ₹</th><th>Rate</th><th>CGST ₹</th><th>SGST ₹</th><th>IGST ₹</th></tr></thead><tbody>"+rows+"</tbody></table><p>Taxable ₹"+money(t.taxable)+" · CGST ₹"+money(t.cgst)+" · SGST ₹"+money(t.sgst)+" · IGST ₹"+money(t.igst)+"</p><h2>Total ₹"+money(t.total)+"</h2><p>Review reference: "+esc(d.reviewReference)+(d.externalIrn?" · IRN "+esc(d.externalIrn):"")+"</p></body></html>";
  return new Response(html,{headers:{"content-type":"text/html; charset=utf-8","cache-control":"private, no-store","content-security-policy":"default-src 'none'; style-src 'unsafe-inline'; frame-ancestors 'none'"}});
 });
}
