import {test,expect} from "bun:test";
import {taxDocumentSchema,validateTaxDocument} from "../src/lib/server/tax-document";
const raw={kind:"invoice",orderNo:"CI",number:"TEST/1",issuedOn:"2026-04-01",supplierName:"Fixture only",supplierAddress:"Fixture address",supplierGstin:"36AAAAA0000A1Z0",recipientName:"Fixture buyer",recipientAddress:"Fixture address",placeOfSupply:"36",reverseCharge:false,reviewReference:"fixture only",externalIssueConfirmed:true,externalComplianceConfirmed:true,lines:[{description:"Fixture",hsn:"1234",quantity:1,unit:"NOS",taxablePaise:10000,rate:5,cgstPaise:250,sgstPaise:250,igstPaise:0}]};
test("GST record requires review and reconciled place-of-supply tax",()=>{
 const input=taxDocumentSchema.parse(raw);
 expect(validateTaxDocument(input).total).toBe(10500);
 expect(taxDocumentSchema.safeParse({...raw,externalIssueConfirmed:false}).success).toBe(false);
 expect(()=>validateTaxDocument({...input,placeOfSupply:"37"})).toThrow();
 expect(()=>validateTaxDocument({...input,issuedOn:"2026-04-31"})).toThrow();
});
