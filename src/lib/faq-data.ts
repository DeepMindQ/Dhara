// Shared visible FAQ and JSON-LD; avoid unsupported marketing or medical claims.
export const FAQS=[
{q:"Where can I find product ingredients and pack sizes?",a:"Open a product to see its recorded ingredients, origins, pack sizes and current prices. Consult the packaging for the full label information."},
{q:"How do I check delivery availability?",a:"Enter your six-digit delivery PIN code at checkout. Delivery charges and eligible payment methods are displayed before you place the order."},
{q:"How do I track an order?",a:"Sign in to My Dhara and open Orders. Courier details and tracking references appear when the merchant records them."},
{q:"How can I request a return or refund?",a:"Read the published returns and refund policies, then open the eligible order in My Dhara or contact customer support."},
{q:"Can I enquire about bulk orders or gifting?",a:"Contact Dhara Naturals with the products, quantities and delivery location. Availability and pricing will be confirmed separately."},
{q:"Where can I find business and registration details?",a:"The website footer contains store contact details, regular opening hours, GSTIN and the supplied FSSAI licence number when available."},
{q:"What is traditional Ganuga oil pressing?",a:"Ganuga is a traditional mechanical pressing method used to extract oil from oil-bearing ingredients. The process can vary by producer and product; check the individual oil information."},
{q:"How should I store my products?",a:"Follow the storage instructions and best-before information on the individual pack. Different products may have different requirements."},
{q:"How are bundle prices and coupons applied?",a:"Bundle prices are displayed with their included products. Additional coupons cannot be applied to baskets containing bundles. Other coupon eligibility and discounts are checked at checkout."},
{q:"Can I pay by cash on delivery?",a:"Available payment methods depend on current store settings and delivery eligibility. Checkout displays the applicable options before an order is placed."}
];
export function searchFaqs(query:string){const words=query.trim().toLowerCase().split(/\s+/).filter(Boolean);return FAQS.map((faq,index)=>({...faq,index})).filter(f=>words.every(w=>(f.q+" "+f.a).toLowerCase().includes(w)));}
