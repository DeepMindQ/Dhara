// Standard Code 39 symbol patterns for digits, upper-case letters and hyphen.
// Reference: ISO/IEC 16388 symbol table; cross-checked against ZXing Code39Reader
// https://github.com/zxing/zxing/blob/master/core/src/main/java/com/google/zxing/oned/Code39Reader.java
const alphabet="0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ-";
const enc=[0x034,0x121,0x061,0x160,0x031,0x130,0x070,0x025,0x124,0x064,0x109,0x049,0x148,0x019,0x118,0x058,0x00d,0x10c,0x04c,0x01c,0x103,0x043,0x142,0x013,0x112,0x052,0x007,0x106,0x046,0x016,0x181,0x0c1,0x1c0,0x091,0x190,0x0d0,0x085];
export function code39Bars(value:string){
 if(!/^[A-Z0-9-]{1,18}$/.test(value))return null;
 let x=10;const bars:{x:number;width:number}[]=[];
 for(const char of "*"+value+"*"){
  const pattern=char==="*"?0x094:enc[alphabet.indexOf(char)];
  for(let i=0;i<9;i++){const width=pattern&(1<<(8-i))?3:1;if(i%2===0)bars.push({x,width});x+=width;}
  x++;
 }
 return {bars,width:x+9};
}
export function orderBarcode(value:string){
 const result=code39Bars(value);if(!result)return "";
 return '<div class="internal-barcode"><svg xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Internal order barcode" viewBox="0 0 '+result.width+' 36" width="100%" height="36"><rect width="'+result.width+'" height="36" fill="white"/>'+result.bars.map(b=>'<rect x="'+b.x+'" y="0" width="'+b.width+'" height="36" fill="black"/>').join("")+'</svg><small>Internal order reference · not courier AWB</small></div>';
}
