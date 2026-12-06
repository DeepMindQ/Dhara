/** Validate the calendar portion before Date parsing can silently normalise it. */
export function parseBatchDate(value:string):Date|null {
 const match=/^(\d{4})-(\d{2})-(\d{2})(?:T\d{2}:\d{2}:\d{2}(?:\.\d{1,3})?(?:Z|[+-]\d{2}:\d{2}))?$/.exec(value);
 if(!match)return null;
 const [,year,month,day]=match,y=Number(year),m=Number(month),d=Number(day);
 if(y<1000||m<1||m>12||d<1||d>31)return null;
 const calendar=new Date(Date.UTC(y,m-1,d));
 if(calendar.getUTCFullYear()!==y||calendar.getUTCMonth()!==m-1||calendar.getUTCDate()!==d)return null;
 const parsed=new Date(value);
 return Number.isFinite(+parsed)?parsed:null;
}
