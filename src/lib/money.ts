// Bound all external rupee numbers to integer paise. Binary JS numbers
// are compatibility/display projections only; do not sum them as currency.
export function paise(value:number):number{
 if(!Number.isFinite(value)||value<0||value>21474836.47)throw Error("Amount outside supported range");
 const scaled=value*100,rounded=Math.round(scaled);
 if(Math.abs(scaled-rounded)>Math.max(1e-8,Math.abs(scaled)*Number.EPSILON*4))throw Error("Fractional paise are not supported");
 return rounded;
}
export function validMoney(value:number){try{paise(value);return true;}catch{return false;}}
export function sumPaise(values:number[]){return values.reduce((n,v)=>n+paise(v),0);}
export function proratedReturnPaise(gross:number,subtotal:number,discount:number,previousGross:number,previousRefund:number){
 const g=paise(gross),s=paise(subtotal),d=paise(discount),prior=paise(previousGross),paid=paise(previousRefund);
 if(s<=0||d>s||prior+g>s)throw Error("Invalid return accounting");
 const entitled=Number(BigInt(prior+g)*BigInt(s-d)/BigInt(s));
 return Math.max(0,entitled-paid);
}
