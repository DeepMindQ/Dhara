export const XPRESSBEES_TRACKING="https://www.xpressbees.com/tracking";
export function isXpressbees(courier:string|null|undefined){return (courier??"").trim().toLowerCase().replace(/[\s-]/g,"")==="xpressbees";}
export function validAwb(value:string){return /^[A-Za-z0-9][A-Za-z0-9-]{2,39}$/.test(value);}
