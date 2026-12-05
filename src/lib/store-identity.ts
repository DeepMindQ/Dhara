// Merchant-supplied store identity. No provider verification or tax approval implied.
export const STORE_IDENTITY = {
 companyAddress:"No. 1, 3-13-126, Sri Niwaspuram, Ramanthapur, Hyderabad, Telangana 500013",
 companyPhone:"+91 95734 50505",
 whatsappNumber:"919573450505",
 storeHours:"Monday – Sunday, 9:00 AM – 10:00 PM",
 gstin:"36AAMFE9746P1ZF",
 fssai:"13626034000613",
} as const;
export function replaceLegacyContact(s:{companyAddress:string;companyPhone:string;whatsappNumber:string}){
 return {
 companyAddress:s.companyAddress==="Farm-direct · Andhra Pradesh & Telangana, India"?STORE_IDENTITY.companyAddress:s.companyAddress,
 companyPhone:s.companyPhone.replace(/\D/g,"")==="919000000000"?STORE_IDENTITY.companyPhone:s.companyPhone,
 whatsappNumber:s.whatsappNumber==="919000000000"?STORE_IDENTITY.whatsappNumber:s.whatsappNumber,
 };
}
