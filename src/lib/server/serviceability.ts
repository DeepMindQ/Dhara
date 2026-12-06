/** Explicit merchant-approved delivery policy. Nationwide eligibility is not a live courier guarantee. */
export function isServiceablePin(pin:string,configured:string,production:boolean) {
  if (!/^[1-9]\d{5}$/.test(pin)) return false;
  const policy=configured.trim();
  if (policy==="DISABLED") return false;
  if (policy==="ALL_INDIA") return true;
  const prefixes=policy.split(",").map(s=>s.trim()).filter(Boolean);
  if (!prefixes.length) return !production;
  return prefixes.some(p=>/^[1-9]\d{2,5}$/.test(p)&&pin.startsWith(p));
}
export function validDeliveryPolicy(value:string) {
  const policy=value.trim();
  return policy===""||policy==="ALL_INDIA"||policy==="DISABLED"||policy.split(",").every(p=>/^[1-9]\d{2,5}$/.test(p.trim()));
}
