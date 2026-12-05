// Small dependency-free OOXML writer. User strings use inlineStr; executive formulas are internally generated.
type Cell=string|number|undefined|null;
const xml=(s:unknown)=>String(s??"").replace(/[\x00-\x08\x0B\x0C\x0E-\x1F]/g,"").replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;").replace(/'/g,"&apos;");
const decl='<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';
const ns='http://schemas.openxmlformats.org/spreadsheetml/2006/main';
function col(n:number){let s="";for(n++;n>0;n=Math.floor((n-1)/26))s=String.fromCharCode(65+(n-1)%26)+s;return s;}
function sheet(rows:Cell[][],header=true,formulas:Record<string,string>={}){
 const count=Math.max(1,...rows.slice(0,1).map(r=>r.length));
 return decl+'<worksheet xmlns="'+ns+'"><sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews><cols>'+Array.from({length:count},(_,i)=>'<col min="'+(i+1)+'" max="'+(i+1)+'" width="'+(i===0?30:22)+'" customWidth="1"/>').join("")+'</cols><sheetData>'+rows.map((r,i)=>'<row r="'+(i+1)+'">'+r.map((v,j)=>{const addr=col(j)+(i+1),style=header&&i===0?' s="1"':typeof v==="number"?' s="2"':"";if(formulas[addr]&&typeof v==="number"&&Number.isFinite(v))return '<c r="'+addr+'" s="2"><f>'+xml(formulas[addr])+'</f><v>'+v+'</v></c>';return typeof v==="number"&&Number.isFinite(v)?'<c r="'+addr+'"'+style+'><v>'+v+'</v></c>':'<c r="'+addr+'" t="inlineStr"'+style+'><is><t xml:space="preserve">'+xml(v)+'</t></is></c>';}).join("")+'</row>').join("")+'</sheetData>'+(header&&rows.length>1?'<autoFilter ref="A1:'+col(count-1)+rows.length+'"/>':"")+'</worksheet>';
}
const table=Array.from({length:256},(_,i)=>{let c=i;for(let j=0;j<8;j++)c=c&1?0xedb88320^(c>>>1):c>>>1;return c>>>0;});
function crc32(b:Buffer){let c=0xffffffff;for(const v of b)c=table[(c^v)&255]^(c>>>8);return (c^0xffffffff)>>>0;}
function zip(files:Record<string,string>){
 const local:Buffer[]=[],central:Buffer[]=[];let offset=0;
 for(const [name,value] of Object.entries(files)){
 const n=Buffer.from(name),data=Buffer.from(value),crc=crc32(data),h=Buffer.alloc(30),c=Buffer.alloc(46);
 h.writeUInt32LE(0x04034b50);h.writeUInt16LE(20,4);h.writeUInt16LE(0x800,6);h.writeUInt16LE(33,12);h.writeUInt32LE(crc,14);h.writeUInt32LE(data.length,18);h.writeUInt32LE(data.length,22);h.writeUInt16LE(n.length,26);
 c.writeUInt32LE(0x02014b50);c.writeUInt16LE(20,4);c.writeUInt16LE(20,6);c.writeUInt16LE(0x800,8);c.writeUInt16LE(33,14);c.writeUInt32LE(crc,16);c.writeUInt32LE(data.length,20);c.writeUInt32LE(data.length,24);c.writeUInt16LE(n.length,28);c.writeUInt32LE(offset,42);
 local.push(h,n,data);central.push(c,n);offset+=h.length+n.length+data.length;
 }
 const cd=Buffer.concat(central),end=Buffer.alloc(22);end.writeUInt32LE(0x06054b50);end.writeUInt16LE(Object.keys(files).length,8);end.writeUInt16LE(Object.keys(files).length,10);end.writeUInt32LE(cd.length,12);end.writeUInt32LE(offset,16);return Buffer.concat([...local,cd,end]);
}
export function reportWorkbook(columns:string[],rows:Record<string,Cell>[],metadata:Cell[][]){
 if(rows.length>50000||columns.length>100)throw Error("Report too large; use a narrower date range");
 return zip({
 "[Content_Types].xml":decl+'<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/><Override PartName="/xl/worksheets/sheet2.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/></Types>',
 "_rels/.rels":decl+'<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>',
 "xl/workbook.xml":decl+'<workbook xmlns="'+ns+'" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="Report data" sheetId="1" r:id="rId1"/><sheet name="Report scope" sheetId="2" r:id="rId2"/></sheets></workbook>',
 "xl/_rels/workbook.xml.rels":decl+'<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet2.xml"/><Relationship Id="rId3" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>',
 "xl/styles.xml":decl+'<styleSheet xmlns="'+ns+'"><fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><color rgb="FFFFFFFF"/><sz val="11"/><name val="Calibri"/></font></fonts><fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FF214334"/><bgColor indexed="64"/></patternFill></fill></fills><borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="3"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="0" fontId="1" fillId="2" borderId="0" xfId="0" applyFont="1" applyFill="1"/><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/></cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>',
 "xl/worksheets/sheet1.xml":sheet([columns.map(c=>c.replaceAll("_"," ")),...rows.map(r=>columns.map(c=>r[c]))]),
 "xl/worksheets/sheet2.xml":sheet([["Field","Value"],...metadata])
 });
}

/** Internal only: formula cells are generated from fixed report schema, never user-provided strings. */
export function executiveWorkbook(report:import("./executive-report").ExecutiveReport){
 const columns=["day","orders","orderValuePaise","delivered","collectionsPaise","refundsPaise","bankCreditsPaise","bankDebitsPaise","expensePaise"] as const;
 const metricColumns:Record<string,string>={orders:"B",orderValuePaise:"C",delivered:"D",collectionsPaise:"E",refundsPaise:"F",bankCreditsPaise:"G",bankDebitsPaise:"H",expensePaise:"I"};
 const metrics=Object.entries(report.kpis),formulas:Record<string,string>={};
 const summary:Cell[][]=[["Metric","Selected period","Previous period","Change %"]];
 for(const [i,[k,v]] of metrics.entries()){const row=i+2;summary.push([k,v.current,v.previous,v.change]);for(const [letter,name,days,value] of [["B","Current daily",report.current.length,v.current],["C","Previous daily",report.previous.length,v.previous]] as const){
 const sum=(c:string)=>"SUM('"+name+"'!"+c+"2:"+c+(days+1)+")";
 const expr=metricColumns[k]?sum(metricColumns[k]):k==="netCollectionsPaise"?sum("E")+"-"+sum("F"):k==="netBankMovementPaise"?sum("G")+"-"+sum("H"):"";
 if(expr&&value!==null)formulas[letter+row]=expr;}
 if(v.change!==null&&k!=="contributionPaise")formulas["D"+row]="IF(C"+row+"=0,\"\",(B"+row+"-C"+row+")/ABS(C"+row+")*100)";
 }
 const tabs=[{name:"Executive summary",rows:summary,formulas},{name:"Current daily",rows:[columns.map(String),...report.current.map(r=>columns.map(c=>r[c]))]},{name:"Previous daily",rows:[columns.map(String),...report.previous.map(r=>columns.map(c=>r[c]))]},{name:"Sales sources",rows:[["Source","Orders","Order value paise"],...report.sourceRows.map(r=>[r.source,r.orders,r.valuePaise])]},{name:"Current operations",rows:[["Metric","Value"],...Object.entries(report.snapshot)]},{name:"Report scope",rows:[["Field","Value"],...Object.entries(report.scope),["Money","Integer INR paise"],["Periods","Order creation, delivery, collection, refund, booked bank movement and expense dates are independent. Prior period is equal length."],["Current operations","Snapshot at generation time, not historical balances."],["Contribution","Delivered cohort, complete evidence only; not statutory profit. Blank means unavailable."],["Formulas","Summary links to daily sheets. Contribution, source breakdown and current operations are fixed snapshots."]]}];
 const files:Record<string,string>={
 "[Content_Types].xml":decl+'<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>'+tabs.map((_,i)=>'<Override PartName="/xl/worksheets/sheet'+(i+1)+'.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>').join("")+'</Types>',
 "_rels/.rels":decl+'<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>',
 "xl/workbook.xml":decl+'<workbook xmlns="'+ns+'" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets>'+tabs.map((t,i)=>'<sheet name="'+t.name+'" sheetId="'+(i+1)+'" r:id="rId'+(i+1)+'"/>').join("")+'</sheets><calcPr calcId="191029" fullCalcOnLoad="1"/></workbook>',
 "xl/_rels/workbook.xml.rels":decl+'<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">'+tabs.map((_,i)=>'<Relationship Id="rId'+(i+1)+'" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet'+(i+1)+'.xml"/>').join("")+'<Relationship Id="rId'+(tabs.length+1)+'" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>',
 "xl/styles.xml":decl+'<styleSheet xmlns="'+ns+'"><fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><color rgb="FFFFFFFF"/><sz val="11"/><name val="Calibri"/></font></fonts><fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FF214334"/><bgColor indexed="64"/></patternFill></fill></fills><borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="3"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="0" fontId="1" fillId="2" borderId="0" xfId="0" applyFont="1" applyFill="1"/><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/></cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>',
 };
 for(const [i,t] of tabs.entries())files["xl/worksheets/sheet"+(i+1)+".xml"]=sheet(t.rows,true,t.formulas);
 return zip(files);
}
