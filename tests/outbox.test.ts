import {test,expect} from "bun:test";
import {randomUUID} from "node:crypto";
import {db} from "../src/lib/db";
import {queueBusinessEmail,processEmailOutbox} from "../src/lib/server/outbox";
test("durable mail dedupe, exclusive delivery claim and retry",async()=>{
 if(!/^postgresql:\/\/[^@]+@(?:127\.0\.0\.1|localhost):543\d\/dhara[a-z0-9_]*(?:\?[^\/]*)?$/.test(process.env.DATABASE_URL??""))throw Error("Disposable database required");
 const id="test:"+randomUUID(),ids=[id];
 try{
  await db.$transaction(async tx=>{
   for(let i=0;i<2;i++)await queueBusinessEmail(tx,id,"test@example.invalid","order_confirmed",{orderNo:"TEST",name:"Test",total:"₹100"});
  });
  expect(await db.emailOutbox.count({where:{id}})).toBe(1);
  let calls=0;
  const delivery=async()=>{calls++;throw Error("fixture timeout");};
  await Promise.all(Array.from({length:5},()=>processEmailOutbox({ids,enabled:true,delivery})));
  expect(calls).toBe(1);
  expect((await db.emailOutbox.findUniqueOrThrow({where:{id}})).status).toBe("pending");
  await db.emailOutbox.update({where:{id},data:{nextAttemptAt:new Date(0)}});
  await processEmailOutbox({ids,enabled:true,delivery:async()=>{calls++;return "fixture-provider";}});
  expect(calls).toBe(2);
  expect((await db.emailOutbox.findUniqueOrThrow({where:{id}})).status).toBe("sent");
  await processEmailOutbox({ids,enabled:true,delivery:async()=>{calls++;return "duplicate";}});
  expect(calls).toBe(2);
 }finally{await db.emailOutbox.deleteMany({where:{id}});}
},30000);
