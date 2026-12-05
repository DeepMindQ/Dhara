import {z} from "zod";
import {validMoney} from "./money";
import {decimalMoneyText} from "./catalogue-admin";
export const CATALOGUE_COLUMNS=["slug","name","category","tagline","description","material","source","unit","primary_image","tax_rate","visibility","pack_id","pack_label","sku","price","mrp"] as const;
const money=z.number().min(.01).max(100000).refine(validMoney);
const row=z.object({slug:z.string().regex(/^[a-z0-9-]{2,80}$/),name:z.string().trim().min(2).max(80),category:z.string().trim().min(2).max(40),tagline:z.string().max(120),description:z.string().max(2000),material:z.string().max(80),source:z.string().max(80),unit:z.string().max(10),primary_image:z.string().min(1).max(200),tax_rate:z.number().int().min(0).max(28),visibility:z.enum(["draft","active","hidden"]),pack_id:z.string().trim().min(1).max(80),pack_label:z.string().trim().min(1).max(40),sku:z.string().max(40),price:money,mrp:money.nullable()}).refine(r=>r.mrp===null||r.mrp>=r.price,"MRP below selling price");
export type CatalogueRow=z.infer<typeof row>;
export function parseCatalogueTable(rows:string[][]){
 if(!rows.length||rows.length>200)throw Error("Enter 1–200 catalogue rows");
 const result=rows.map((input,i)=>{const v=input.map(value=>value.trim());if(v.length!==CATALOGUE_COLUMNS.length||!/^\d+$/.test(v[9])||!decimalMoneyText(v[14])||(v[15]&&!decimalMoneyText(v[15])))throw Error("Missing data in row "+(i+2));const object=Object.fromEntries(CATALOGUE_COLUMNS.map((k,j)=>[k,v[j]]));const parsed=row.safeParse({...object,tax_rate:Number(object.tax_rate),price:Number(object.price),mrp:object.mrp?Number(object.mrp):null,visibility:object.visibility||"draft"});if(!parsed.success)throw Error("Row "+(i+2)+": "+(parsed.error.issues[0]?.message??"Invalid data"));return parsed.data;});
 return groupCatalogueRows(result);
}
export function groupCatalogueRows(rows:CatalogueRow[]){
 const map=new Map<string,CatalogueRow[]>();for(const rowInput of rows){const parsed=row.safeParse(rowInput);if(!parsed.success)throw Error("Invalid catalogue row");const r=parsed.data,group=map.get(r.slug)??[];if(group.some(x=>x.pack_id===r.pack_id)||group.length>=8)throw Error("Duplicate or excessive pack rows: "+r.slug);if(group.length&&CATALOGUE_COLUMNS.slice(0,11).some(k=>r[k]!==group[0][k]))throw Error("Product metadata must match across variant rows: "+r.slug);group.push(r);map.set(r.slug,group);}
 return [...map].sort(([a],[b])=>a.localeCompare(b)).map(([slug,rows])=>({slug,rows:rows.sort((a,b)=>a.pack_id.localeCompare(b.pack_id))}));
}
export function samePackEvidence(a:{id:string;label:string;sku?:string;price:number;mrp?:number}[],rows:CatalogueRow[]){return a.length===rows.length&&rows.every(r=>a.some(p=>p.id===r.pack_id&&p.label===r.pack_label&&(p.sku??"")===r.sku&&p.price===r.price&&(p.mrp??null)===r.mrp));}
