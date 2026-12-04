// The browser never interprets a gateway modal dismissal or a callback alone as capture.
export async function verifyCheckoutCapture(response:Record<string,string>,request:typeof fetch,signal?:AbortSignal):Promise<boolean>{
 try{const result=await request("/api/payments/razorpay",{method:"PATCH",headers:{"content-type":"application/json"},body:JSON.stringify(response),signal});if(!result.ok)return false;const evidence=await result.json();return evidence?.ok===true;}catch{return false;}
}
