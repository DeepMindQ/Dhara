/** Explicit merchant-approved delivery areas; no assumed nationwide service. */
export function isServiceablePin(pin:string,configured:string,production:boolean) {
  if (!/^[1-9]\d{5}$/.test(pin)) return false;
  const prefixes=configured.split(",").map(s=>s.trim()).filter(Boolean);
  if (!prefixes.length) return !production;
  return prefixes.some(p=>/^[1-9]\d{2,5}$/.test(p)&&pin.startsWith(p));
}
