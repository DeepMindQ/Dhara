export const DEFAULT_SEARCH={searchTitle:"",searchDescription:"",googleVerification:"",bingVerification:""};
export const verificationPattern=/^[A-Za-z0-9_-]{0,128}$/;
export function searchMetadata(s:Partial<typeof DEFAULT_SEARCH>){
 const title=s.searchTitle?.trim(),description=s.searchDescription?.trim();
 const google=s.googleVerification?.trim(),bing=s.bingVerification?.trim();
 return {...(title?{title:{absolute:title}}:{}),...(description?{description}:{}),...((google&&verificationPattern.test(google)||bing&&verificationPattern.test(bing))?{verification:{...(google&&verificationPattern.test(google)?{google}:{}),...(bing&&verificationPattern.test(bing)?{other:{"msvalidate.01":bing}}:{})}}:{})};
}
