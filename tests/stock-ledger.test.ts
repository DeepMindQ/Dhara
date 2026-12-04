import {test,expect} from "bun:test";
import {db} from "../src/lib/db";
import {randomUUID} from "node:crypto";
import {planAndReserveBatches,releaseBatches} from "../src/lib/server/inventory";
test("stock journal is atomic and reflects allocation, rollback and release",async()=>{
 if(!/^postgresql:\/\/[^@]+@(?:127\.0\.0\.1|localhost):543\d\/dhara[a-z0-9_]*(?:\?[^\/]*)?$/.test(process.env.DATABASE_URL??""))throw Error("Disposable DB required");
 const k=randomUUID(),p=await db.product.create({data:{slug:k,name:"CI",category:"oils",image:"",packs:"[]"}});
 try{
 const b=await db.productBatch.create({data:{productId:p.id,packId:"p1",packLabel:"1L",sku:k,batchCode:k,qty:5,bestBefore:new Date(Date.now()+90*86400000)}});
 await expect(db.$transaction(async tx=>{await planAndReserveBatches(tx,[{productId:p.id,packId:"p1",qty:2}],14);throw Error("rollback");})).rejects.toThrow("rollback");
 expect(await db.stockMovement.count({where:{batchId:b.id}})).toBe(1);
 await db.$transaction(tx=>planAndReserveBatches(tx,[{productId:p.id,packId:"p1",qty:2}],14));
 await db.$transaction(tx=>releaseBatches(tx,[{batchId:b.id,qty:2}]));
 const movements=await db.stockMovement.findMany({where:{batchId:b.id}});
 expect(movements.map(m=>m.kind).sort()).toEqual(["allocated","received","released"]);
 expect(movements.reduce((n,m)=>n+m.delta,0)).toBe(5);
 }finally{await db.product.delete({where:{id:p.id}});await db.stockMovement.deleteMany({where:{productId:p.id}});}
},30000);
