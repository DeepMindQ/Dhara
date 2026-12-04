import {test,expect} from "bun:test";
import {randomUUID} from "node:crypto";
import {db} from "../src/lib/db";
import {markPaymentCaptured,markPaymentFailed,sweepAbandonedPayments} from "../src/lib/server/payments";
import {cancelUnpaidOrder} from "../src/lib/server/cancellation";
test("capture evidence, concurrent callbacks, late failure and abandoned order recovery",async()=>{
 if(!/^postgresql:\/\/[^@]+@(?:127\.0\.0\.1|localhost):543\d\/dhara[a-z0-9_]*(?:\?[^\/]*)?$/.test(process.env.DATABASE_URL??"")) throw Error("Disposable DB required");
 const ids:string[]=[];
 const fixture=async()=>{
  const key=randomUUID(), gatewayOrderId="order_"+key, gatewayPaymentId="pay_"+key;
  const order=await db.order.create({data:{orderNo:"TEST-"+key,customerName:"CI only",phone:"9999999999",address:"CI only",city:"Test",pincode:"500001",paymentMethod:"razorpay",subtotal:100,shipping:0,total:100,status:"payment_pending",createdAt:new Date(Date.now()-3600000),payments:{create:{method:"razorpay",gateway:"razorpay",gatewayOrderId,amount:100,status:"pending"}}}});
  ids.push(order.id);
  const evidence={id:gatewayPaymentId,order_id:gatewayOrderId,amount:10000,currency:"INR",status:"captured"};
  return {order,opts:{gatewayPaymentId,gatewayOrderId,evidence}};
 };
 try{
  const a=await fixture();
  expect((await markPaymentCaptured({...a.opts,evidence:{...a.opts.evidence,amount:1}})).ok).toBe(false);
  const results=await Promise.all(Array.from({length:6},()=>markPaymentCaptured(a.opts)));
  expect(results.filter(r=>r.ok&&!r.already)).toHaveLength(1);
  expect(results.every(r=>r.ok)).toBe(true);
  await markPaymentFailed(a.opts);
  expect((await db.order.findUniqueOrThrow({where:{id:a.order.id}})).status).toBe("placed");
  expect((await db.payment.findFirstOrThrow({where:{orderId:a.order.id}})).status).toBe("success");
  const b=await fixture();
  expect(await cancelUnpaidOrder(b.order.id,"CI cancelled")).toBe(true);
  const late=await markPaymentCaptured(b.opts);
  expect(late.ok&&late.late).toBe(true);
  expect((await db.order.findUniqueOrThrow({where:{id:b.order.id}})).status).toBe("cancelled");
  const c=await fixture();
  await Promise.all([sweepAbandonedPayments(),sweepAbandonedPayments()]);
  expect((await db.order.findUniqueOrThrow({where:{id:c.order.id}})).status).toBe("cancelled");
 }finally{await db.order.deleteMany({where:{id:{in:ids}}});}
},60000);
