// Restricted, bounded reader for the exported catalogue .xlsx template.
// No macro/formula execution, filesystem extraction, or external XML resolution.
import {inflateRawSync} from "node:zlib";
import {parsePriceRows} from "@/lib/catalogue-admin";
const MAX_FILE=2*1024*1024,MAX_XML=4*1024*1024;
const bad=()=>{throw Error("Invalid or unsupported Excel workbook; use the exported catalogue template");};
export async function readPriceUpload(req:Request){
 const declared=Number(req.headers.get("content-length")??0);if(declared>MAX_FILE)throw Error("Excel file exceeds 2 MB");
 if(!req.body)throw Error("Excel file required");
 const reader=req.body.getReader(),chunks:Uint8Array[]=[];let length=0;
 try{for(;;){const {done,value}=await reader.read();if(done)break;length+=value.length;if(length>MAX_FILE){await reader.cancel();throw Error("Excel file exceeds 2 MB");}chunks.push(value);}}finally{reader.releaseLock();}
 return Buffer.concat(chunks);
}
function xmlParts(zip:Buffer){
 if(zip.length<22||zip.length>MAX_FILE)return bad();
 let end=-1;for(let i=zip.length-22;i>=Math.max(0,zip.length-65557);i--){if(zip.readUInt32LE(i)===0x06054b50&&i+22+zip.readUInt16LE(i+20)===zip.length){end=i;break;}}
 if(end<0||zip.readUInt16LE(end+4)||zip.readUInt16LE(end+6))return bad();
 const count=zip.readUInt16LE(end+10),size=zip.readUInt32LE(end+12),start=zip.readUInt32LE(end+16);
 if(!count||count>100||count!==zip.readUInt16LE(end+8)||start+size!==end)return bad();
 let pos=start;const parts=new Map<string,string>(),names=new Set<string>();
 for(let i=0;i<count;i++){
  if(pos+46>end||zip.readUInt32LE(pos)!==0x02014b50)return bad();
  const flags=zip.readUInt16LE(pos+8),method=zip.readUInt16LE(pos+10),compressed=zip.readUInt32LE(pos+20),uncompressed=zip.readUInt32LE(pos+24),n=zip.readUInt16LE(pos+28),x=zip.readUInt16LE(pos+30),c=zip.readUInt16LE(pos+32),offset=zip.readUInt32LE(pos+42);
  if(pos+46+n+x+c>end||flags&1)return bad();
  const name=zip.subarray(pos+46,pos+46+n).toString("utf8");if(names.has(name))return bad();names.add(name);pos+=46+n+x+c;
  if(!["xl/worksheets/sheet1.xml","xl/sharedStrings.xml"].includes(name))continue;
  if(uncompressed>MAX_XML||compressed>MAX_FILE||offset+30>start||zip.readUInt32LE(offset)!==0x04034b50||zip.readUInt16LE(offset+8)!==method)return bad();
  const localN=zip.readUInt16LE(offset+26),localX=zip.readUInt16LE(offset+28),from=offset+30+localN+localX;
  if(from+compressed>start||zip.subarray(offset+30,offset+30+localN).toString("utf8")!==name)return bad();
  const bytes=zip.subarray(from,from+compressed);let out:Buffer;
  if(method===0)out=bytes;else if(method===8)out=inflateRawSync(bytes,{maxOutputLength:MAX_XML});else return bad();
  if(out.length!==uncompressed)return bad();const xml=out.toString("utf8");if(/<!DOCTYPE|<!ENTITY/i.test(xml))return bad();parts.set(name,xml);
 }
 if(pos!==end||!parts.has("xl/worksheets/sheet1.xml"))return bad();
 return parts;
}
function decode(s:string){return s.replace(/&(?:amp|lt|gt|quot|apos|#\d+|#x[0-9a-fA-F]+);/g,v=>{
 const chars:Record<string,string>={"&amp;":"&","&lt;":"<","&gt;":">","&quot;":'"',"&apos;":"'"};
 if(chars[v])return chars[v];const cp=v.startsWith("&#x")?parseInt(v.slice(3,-1),16):parseInt(v.slice(2,-1),10);if(!Number.isInteger(cp)||cp<32||cp>0x10ffff)return bad();return String.fromCodePoint(cp);
 });}
function texts(xml:string){return [...xml.matchAll(/<t(?:\s[^>]*)?>([^<]*)<\/t>/g)].map(m=>decode(m[1])).join("");}
export function workbookTable(bytes:Buffer,columns:string[],maxRows=200){
 const parts=xmlParts(bytes),shared=[...(parts.get("xl/sharedStrings.xml")??"").matchAll(/<si(?:\s[^>]*)?>([\s\S]*?)<\/si>/g)].map(m=>texts(m[1]));
 const xml=parts.get("xl/worksheets/sheet1.xml")!,sheet=xml.match(/<sheetData(?:\s[^>]*)?>([\s\S]*?)<\/sheetData>/)?.[1];if(!sheet)return bad();
 const rows:string[][]=[],seen=new Set<number>();
 const columnName=(n:number)=>{let name="";for(n++;n>0;n=Math.floor((n-1)/26))name=String.fromCharCode(65+(n-1)%26)+name;return name;};const allowed=columns.map((_,i)=>columnName(i));
 for(const row of sheet.matchAll(/<row\b([^>]*)>([\s\S]*?)<\/row>/g)){
  const number=Number(row[1].match(/\br="(\d+)"/)?.[1]);if(!Number.isInteger(number)||number<1||seen.has(number))return bad();seen.add(number);
  const cells:Record<string,string>={};
  for(const cell of row[2].matchAll(/<c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)){
   const address=cell[1].match(/\br="([A-Z]+)(\d+)"/);if(!address||Number(address[2])!==number)return bad();
   const col=address[1];if(!allowed.includes(col))continue;if(Object.prototype.hasOwnProperty.call(cells,col))return bad();
   const body=cell[2]??"",type=cell[1].match(/\bt="([^"]+)"/)?.[1]??"n";
   if(/<f(?:\s|>|\/)/.test(body))throw Error("Formula cells are not accepted in price imports; paste values");
   const value=body.match(/<v>([^<]*)<\/v>/)?.[1]??"";
   if(type==="inlineStr")cells[col]=texts(body);
   else if(type==="s"){const i=Number(value);if(!value||!Number.isInteger(i)||i<0||i>=shared.length)return bad();cells[col]=shared[i];}
   else if(type==="n"||type==="str")cells[col]=decode(value);
   else if(!value)cells[col]="";else return bad();
  }
  const values=allowed.map(c=>(cells[c]??"").trim());
  if(!values.some(Boolean))continue;
  if(rows.length>=maxRows+1)throw Error("Import at most "+maxRows+" data rows");
  if(values.some(v=>v.length>4000))throw Error("Cell exceeds length limit in row "+number);
  rows.push(values);
 }
 const normalize=(v:string)=>v.toLowerCase().replace(/[\s_]/g,"");if(!rows.length||rows[0].map(normalize).join(",")!==columns.map(normalize).join(","))throw Error("First sheet headers do not match the exported template");return rows.slice(1);
}
export function priceWorkbookRows(bytes:Buffer){const rows=workbookTable(bytes,["product_id","pack_id","price"]);if(rows.some(r=>r.some(v=>!v||/[,\r\n]/.test(v)||v.length>128)))throw Error("Invalid or missing price row");const csv="productid,packid,price\n"+rows.map(r=>r.join(",")).join("\n");parsePriceRows(csv);return csv;}
