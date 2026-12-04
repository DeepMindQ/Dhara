// Offline signed-webhook integration tests. No merchant credentials, no provider calls.
import assert from "node:assert/strict";
import {createHmac,randomUUID} from "node:crypto";
if (!/^postgresql:\/\/[^@]+@(?:127\.0\.0\.1|localhost):543\d\/dhara[a-z0-9_]*(?:\?[^\/]*)?$/.test(process.env.DATABASE_URL??"") || process.env.RAZORPAY_KEY_ID || process.env.RAZORPAY_KEY_SECRET || process.env.RESEND_API_KEY) throw Error("Disposable DB and no real credentials required");
process.env.RAZORPAY_MODE="off";
process.env.RAZORPAY_WEBHOOK_SECRET="offline-fixture-webhook-secret";
process.env.ALLOW_PAYMENT_SIMULATION="true";
const {db}=await import("../src/lib/db");
const {POST}=await import("../src/app/api/webhooks/razorpay/route");
const suffix=randomUUID(), orderId="sim_order_"+suffix,paymentId="sim_pay_"+suffix;
const events:string[]=[];let localId:string|undefined;
const send=async(id:string,entity:unknown,signature?:string)=>{
 events.push(id);
 const raw=JSON.stringify({event:"payment.captured",payload:{payment:{entity}}});
 const sig=signature??createHmac("sha256",process.env.RAZORPAY_WEBHOOK_SECRET!).update(raw).digest("hex");
 return POST(new Request("http://localhost/api/webhooks/razorpay",{method:"POST",headers:{"x-razorpay-event-id":id,"x-razorpay-signature":sig},body:raw}));
};
try{
 const entity={id:paymentId,order_id:orderId,amount:10000,currency:"INR",status:"captured"};
 const eid="evt_"+suffix;
 assert.equal((await send(eid,entity,"0".repeat(64))).status,400);
 assert.equal((await send(eid,entity)).status,500); // gateway link not recorded yet
 assert.equal((await db.webhookEvent.findUnique({where:{id:eid}}))?.status,"error");
 const order=await db.order.create({data:{orderNo:"CI-"+suffix,customerName:"CI",phone:"9999999999",address:"CI",city:"CI",pincode:"500001",subtotal:100,shipping:0,total:100,status:"payment_pending",paymentMethod:"razorpay",payments:{create:{gateway:"razorpay",method:"razorpay",amount:100,status:"pending",gatewayOrderId:orderId}}}});
 localId=order.id;
 assert.equal((await send("bad_"+suffix,{...entity,amount:9999})).status,500);
 assert.equal((await db.order.findUnique({where:{id:localId}}))?.status,"payment_pending");
 assert.equal((await send(eid,entity)).status,200);
 const duplicate=await send(eid,entity);assert.equal(duplicate.status,200);assert.equal((await duplicate.json()).duplicate,true);
 assert.equal((await send(eid,{...entity,amount:1})).status,409);
 assert.equal((await db.order.findUnique({where:{id:localId}}))?.status,"placed");
 assert.equal((await db.webhookEvent.findUnique({where:{id:eid}}))?.status,"processed");
 console.log("Offline signed webhook fixture passed: bad HMAC, unknown payment retry, amount mismatch, replay and identity conflict");
}finally{
 if(localId) await db.order.deleteMany({where:{id:localId}});
 await db.webhookEvent.deleteMany({where:{id:{in:events}}});
 await db.$disconnect();
}
