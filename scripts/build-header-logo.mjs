// Derive compact horizontal header art from the supplied transparent
// masters. Rectangular crops only; no tracing, retyping or distortion.
import sharp from "sharp";
import {existsSync,mkdirSync,renameSync} from "node:fs";
import {join} from "node:path";
const directory=join(process.cwd(),"public","brand");
const variants=[
 {variant:"light",height:782,emblem:{left:100,top:10,width:717,height:535},wordmark:{left:12,top:549,width:887,height:223}},
 {variant:"dark",height:794,emblem:{left:100,top:10,width:717,height:546},wordmark:{left:12,top:559,width:887,height:225}},
];
mkdirSync(directory,{recursive:true});
const input=v=>join(directory,"dhara-naturals-logo-"+v.variant+"-transparent.png");
if(!variants.every(v=>existsSync(input(v))))throw Error("Both approved transparent logo masters are required to build the horizontal header");
for(const v of variants){
 const original=input(v),meta=await sharp(original).metadata();
 if(meta.width!==909||meta.height!==v.height||!meta.hasAlpha)throw Error("Logo master dimensions or transparency changed; review crop bounds before building: "+v.variant);
 const crop=async(bounds,width,height)=>sharp(original).extract(bounds).resize({width,height,fit:"inside",kernel:"lanczos3"}).png().toBuffer({resolveWithObject:true});
 const emblem=await crop(v.emblem,320,232),wordmark=await crop(v.wordmark,614,190);
 const target=join(directory,"dhara-header-"+v.variant+".webp"),temp=target+".tmp";
 await sharp({create:{width:960,height:252,channels:4,background:{r:0,g:0,b:0,alpha:0}}}).composite([
  {input:emblem.data,left:8+Math.floor((320-emblem.info.width)/2),top:Math.floor((252-emblem.info.height)/2)},
  {input:wordmark.data,left:338+Math.floor((614-wordmark.info.width)/2),top:Math.floor((252-wordmark.info.height)/2)}
 ]).webp({lossless:true,effort:6}).toFile(temp);
 renameSync(temp,target);
 const result=await sharp(target).metadata();
 if(result.width!==960||result.height!==252||!result.hasAlpha)throw Error("Invalid horizontal artwork "+v.variant);
 console.log("Horizontal master-derived header:",v.variant,result.width+"x"+result.height,result.size??"");
}
