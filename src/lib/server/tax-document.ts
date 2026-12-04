import {z} from "zod";
const gstin=z.string().trim().toUpperCase().regex(/^\d{2}[A-Z]{5}\d{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/);
const cents=z.number().int().min(0).max(2147483647);
export const taxDocumentSchema=z.object({
 kind:z.enum(["invoice","credit_note"]),orderNo:z.string().min(1).max(80),refundId:z.string().max(100).optional(),
 number:z.string().trim().regex(/^[A-Za-z0-9/-]{1,16}$/),issuedOn:z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
 supplierName:z.string().trim().min(2).max(200),supplierAddress:z.string().trim().min(5).max(500),supplierGstin:gstin,
 recipientName:z.string().trim().min(2).max(200),recipientAddress:z.string().trim().min(5).max(500),recipientGstin:gstin.optional(),
 placeOfSupply:z.string().regex(/^\d{2}$/),reverseCharge:z.literal(false),
 reviewReference:z.string().trim().min(8).max(200),externalIssueConfirmed:z.literal(true),
 // E-invoice/IRN and other statutory applicability must be checked by the accountant externally.
 externalComplianceConfirmed:z.literal(true),externalIrn:z.string().trim().max(128).optional(),
 lines:z.array(z.object({description:z.string().trim().min(1).max(250),hsn:z.string().regex(/^\d{4,8}$/),quantity:z.number().positive().max(100000),unit:z.string().min(1).max(20),taxablePaise:cents,rate:z.number().min(0).max(40),cgstPaise:cents,sgstPaise:cents,igstPaise:cents})).min(1).max(100),
});
export type TaxDocumentInput=z.infer<typeof taxDocumentSchema>;
export function validateTaxDocument(input:TaxDocumentInput){
 const date=new Date(input.issuedOn+"T00:00:00+05:30");
 if(!Number.isFinite(+date)||new Date(+date+19800000).toISOString().slice(0,10)!==input.issuedOn||+date>Date.now())throw Error("Invalid issue date");
 const fiscalStart=Number(input.issuedOn.slice(0,4))-(Number(input.issuedOn.slice(5,7))<4?1:0);
 const intra=input.supplierGstin.slice(0,2)===input.placeOfSupply;
 let taxable=0,cgst=0,sgst=0,igst=0;
 for(const l of input.lines){
  const tax=Math.round(l.taxablePaise*l.rate/100);
  if(l.cgstPaise+l.sgstPaise+l.igstPaise!==tax)throw Error("Tax line does not reconcile");
  if(intra?(l.igstPaise!==0||Math.abs(l.cgstPaise-l.sgstPaise)>1):(l.cgstPaise!==0||l.sgstPaise!==0))throw Error("Tax components do not match place of supply");
  taxable+=l.taxablePaise;cgst+=l.cgstPaise;sgst+=l.sgstPaise;igst+=l.igstPaise;
 }
 const total=taxable+cgst+sgst+igst;
 if(!Number.isSafeInteger(total)||total<=0||total>2147483647)throw Error("Invalid total");
 return {date,financialYear:fiscalStart+"-"+(fiscalStart+1),taxable,cgst,sgst,igst,total};
}
