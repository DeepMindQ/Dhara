// All provider fee arithmetic is in integer paise. Fee includes tax.
export function gatewayFeeBreakdown(amountPaise:number,fee:unknown,tax:unknown) {
  if(typeof fee!=="number"||typeof tax!=="number"||![amountPaise,fee,tax].every(Number.isSafeInteger)||amountPaise<=0||fee<0||tax<0||tax>fee||fee>amountPaise||amountPaise>2147483647) throw Error("Invalid gateway fee evidence");
  return {feePaise:fee,feeTaxPaise:tax,expectedNetPaise:amountPaise-fee};
}
export function parseRupees(value:string):number {
  if(!/^\d{1,8}(\.\d{1,2})?$/.test(value)) throw Error("Enter a nonnegative amount with at most two decimals");
  const [whole,decimal=""]=value.split(".");
  const paise=Number(whole)*100+Number(decimal.padEnd(2,"0"));
  if(paise>2147483647) throw Error("Amount too large");
  return paise;
}
