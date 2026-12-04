import { test, expect } from "bun:test";
import { randomUUID } from "node:crypto";
import { db } from "../src/lib/db";
import { allocateDocumentNumber, holdBatchUnits, inCommerceTransaction } from "../src/lib/server/commerce-db";
if (!/^postgresql:\/\/dhara_ci:dhara_ci@(?:127\.0\.0\.1|localhost):5432\/dhara_(?:ci|test)(?:\?schema=public)?$/.test(process.env.DATABASE_URL ?? "")) {
  throw new Error("Use isolated local PostgreSQL only");
}

test("25 concurrent sequence allocations are unique and gapless", async () => {
  const series = "TEST-" + randomUUID().replaceAll("-", "").toUpperCase();
  try {
    const numbers = await Promise.all(Array.from({length:25}, () => inCommerceTransaction(tx => allocateDocumentNumber(tx, series))));
    expect(numbers.sort((a,b)=>a-b)).toEqual(Array.from({length:25}, (_,i)=>i+1));
    await expect(inCommerceTransaction(async tx => { await allocateDocumentNumber(tx, series); throw Error("rollback"); })).rejects.toThrow("rollback");
    expect(await inCommerceTransaction(tx=>allocateDocumentNumber(tx,series))).toBe(26);
  } finally { await db.documentSequence.deleteMany({where:{series}}); }
}, 30000);

test("conditional batch holds cannot oversell; expired/quarantined batches and rollback", async () => {
  const key = randomUUID();
  const product = await db.product.create({data:{slug:"test-"+key,name:"Test only",category:"oils",image:"",packs:"[]"}});
  const variant = await db.productVariant.create({data:{productId:product.id,packId:"test",sku:key,label:"Test",pricePaise:100,mrpPaise:100,active:true}});
  const now = new Date();
  const day = 86400000;
  try {
    const batch = await db.inventoryBatch.create({data:{variantId:variant.id,lotNo:"valid",manufacturedAt:new Date(+now-day),expiresAt:new Date(+now+day),available:10}});
    const expired = await db.inventoryBatch.create({data:{variantId:variant.id,lotNo:"expired",manufacturedAt:new Date(+now-2*day),expiresAt:new Date(+now-day),available:10}});
    const quarantined = await db.inventoryBatch.create({data:{variantId:variant.id,lotNo:"quarantine",manufacturedAt:new Date(+now-day),expiresAt:new Date(+now+day),available:10,quarantined:true}});
    await expect(inCommerceTransaction(async tx=>{ expect(await holdBatchUnits(tx,batch.id,1,now)).toBe(true); throw Error("rollback"); })).rejects.toThrow("rollback");
    const results=await Promise.all(Array.from({length:25},()=>inCommerceTransaction(tx=>holdBatchUnits(tx,batch.id,1,now))));
    expect(results.filter(Boolean)).toHaveLength(10);
    const after=await db.inventoryBatch.findUniqueOrThrow({where:{id:batch.id}});
    expect([after.available,after.reserved]).toEqual([0,10]);
    expect(await inCommerceTransaction(tx=>holdBatchUnits(tx,expired.id,1,now))).toBe(false);
    expect(await inCommerceTransaction(tx=>holdBatchUnits(tx,quarantined.id,1,now))).toBe(false);
    await expect(db.inventoryBatch.update({where:{id:batch.id},data:{available:-1}})).rejects.toThrow();
  } finally {
    await db.inventoryBatch.deleteMany({where:{variantId:variant.id}});
    await db.productVariant.delete({where:{id:variant.id}});
    await db.product.delete({where:{id:product.id}});
  }
}, 30000);

test("gateway event identity is unique per provider", async () => {
  const eventId=randomUUID();
  try {
    await db.gatewayEvent.create({data:{provider:"test",eventId,payloadHash:"test"}});
    await expect(db.gatewayEvent.create({data:{provider:"test",eventId,payloadHash:"changed"}})).rejects.toThrow();
  } finally { await db.gatewayEvent.deleteMany({where:{provider:"test",eventId}}); }
});
