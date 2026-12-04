export function adjustedBankCredit(grossPaise:number,feePaise:number,adjustments:{kind:string;amountPaise:number}[]){
 if(!Number.isSafeInteger(grossPaise)||!Number.isSafeInteger(feePaise)||feePaise<0||grossPaise<feePaise)throw Error("Invalid settlement base");
 let result=grossPaise-feePaise;
 for(const a of adjustments){
  if(!Number.isSafeInteger(a.amountPaise)||a.amountPaise<=0||!["refund","debit","credit"].includes(a.kind))throw Error("Invalid adjustment");
  result+=a.kind==="credit"?a.amountPaise:-a.amountPaise;
 }
 if(!Number.isSafeInteger(result)||result<0||result>2147483647)throw Error("Settlement requires batch-level review");
 return result;
}
