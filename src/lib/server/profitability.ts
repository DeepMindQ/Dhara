// Management contribution, not statutory accounting. Missing cost evidence never becomes zero.
export type ContributionInput={grossPaise:number;refundPaise:number;itemCostPaise:number|null;replacementCostPaise:number|null;feePaise:number|null;courierPaise:number|null;packagingPaise:number|null;otherPaise:number;taxPaise:number|null};
export function contribution(input:ContributionInput){
 const missing=Object.entries(input).filter(([,v])=>v===null).map(([k])=>k);
 for(const v of Object.values(input))if(v!==null&&(!Number.isSafeInteger(v)||v<0))throw Error("Invalid contribution data");
 const knownCost=(input.itemCostPaise??0)+(input.replacementCostPaise??0)+(input.feePaise??0)+(input.courierPaise??0)+(input.packagingPaise??0)+input.otherPaise;
 const netReceipts=input.grossPaise-input.refundPaise;
 const beforeTax=missing.some(k=>k!=="taxPaise")?null:netReceipts-knownCost;
 return {netReceipts,knownCost,missing,beforeTax,afterOutputTax:beforeTax===null||input.taxPaise===null?null:beforeTax-input.taxPaise};
}
