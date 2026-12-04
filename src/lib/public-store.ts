export type PublicStore={phone:string;email:string;whatsapp:string;deliveryNote:string};
export const PREVIEW_STORE:PublicStore={phone:"",email:"",whatsapp:"",deliveryNote:"Delivery options confirmed at checkout"};
export function publicStore(s:{companyPhone:string;supportEmail:string;whatsappNumber:string;codEnabled:boolean;freeShippingThreshold:number;deliveryPinPrefixes:string}):PublicStore{
 const phone=s.companyPhone.trim(),email=s.supportEmail.trim(),wa=s.whatsappNumber.trim();
 return {phone:phone.replace(/\D/g,"")==="919000000000"?"":phone,email:["care@dharanatural.com","care@dharanaturals.in","hello@dharanaturals.in"].includes(email.toLowerCase())?"":email,whatsapp:/^[1-9]\d{7,14}$/.test(wa)&&wa!=="919000000000"?wa:"",deliveryNote:s.deliveryPinPrefixes.trim()?((s.codEnabled?"COD available · ":"")+"Delivery charges confirmed at checkout"):"Delivery options confirmed at checkout"};
}
export function whatsappLink(number:string){return number?"https://wa.me/"+number+"?text="+encodeURIComponent("Hi Dhara Naturals! I'd like to enquire about your products."):"";}
