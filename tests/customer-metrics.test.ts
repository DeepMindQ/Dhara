import {test,expect} from "bun:test";
import {customerMetrics} from "../src/lib/server/customer-metrics";
test("customer metrics separate unpaid confirmed order value and actual collections",()=>{
 const d=new Date("2026-12-01");const r=customerMetrics([{status:"placed",total:100.17,createdAt:d},{status:"payment_pending",total:500,createdAt:d},{status:"delivered",total:200.33,createdAt:d,payments:[{amount:200.33,status:"partially_refunded"}],refunds:[{amount:10.12,status:"completed"}]}],d);
 expect(r.orders).toBe(2);expect(r.orderValue).toBe(300.5);expect(r.netCollected).toBe(190.21);expect(r.segment).toBe("Repeat customer");
});
