import { cn } from "@/lib/utils";
import { asset } from "@/lib/asset";

/* The real Dhara crest — extracted from the brand poster PDF:
   green eagle with spread wings, laurel branches and a golden oil
   drop at its heart, set in a forest disc with double gold rings. */
export function LogoMark({ className }: { className?: string }) {
  return (
    <img
      src={asset("/brand/emblem-disc.png")}
      alt=""
      aria-hidden="true"
      className={cn("h-8 w-8 shrink-0 drop-shadow-[0_2px_6px_rgba(217,161,59,0.35)] sm:h-10 sm:w-10", className)}
    />
  );
}

export function Logo({
  className,
  compact = false,
  tagline = false,
}: {
  className?: string;
  compact?: boolean;
  tagline?: boolean;
}) {
  return (
    <span className={cn("inline-flex items-center gap-3", className)}>
      <LogoMark />
      {!compact && (
        <span className="flex flex-col leading-none">
          <span className="font-cinzel text-[0.94rem] font-bold leading-none tracking-wide sm:text-[1.18rem]">
            <span className="text-gold-dark">DHARA</span>{" "}
            <span className="text-leaf">NATURALS</span>
          </span>
          <span
            className={cn(
              "mt-1.5 hidden items-center gap-1.5 text-[0.56rem] font-semibold uppercase tracking-[0.32em] text-gold/90 sm:flex",
              tagline ? "flex" : "hidden sm:flex"
            )}
          >
            Rooted In Purity
          </span>
        </span>
      )}
    </span>
  );
}

/** Keep the merchant artwork unchanged. Select a variant by the surface,
 * not simply by the site theme: the footer is dark even in light mode.
 * A build without the complete pair retains the previously approved artwork.
 */
type LogoSurface="theme"|"light"|"dark";
const BRAND_ALT="Dhara Naturals — A Unit of Eaglefleet Exim — Rooted In Purity";
const THEME_LOGOS=process.env.NEXT_PUBLIC_DHARA_THEME_LOGOS==="1";
export function OfficialLogo({className,priority=false,surface="theme"}:{className?:string;priority?:boolean;surface?:LogoSurface}){
 const shared={loading:priority?"eager" as const:"lazy" as const,decoding:"async" as const,"data-brand-artwork":"official"};
 if(!THEME_LOGOS)return <img {...shared} alt={BRAND_ALT} src={asset("/brand/dhara-official-logo.webp")} width={360} height={188} className={cn("block h-auto max-w-full rounded-sm bg-white object-contain",className)} fetchPriority={priority?"high":"auto"} data-brand-variant="legacy"/>;
 return <span className={cn("official-theme-logo relative block max-w-full shrink-0",className)} data-brand-surface={surface}>
  {surface!=="dark"&&<img {...shared} alt={BRAND_ALT} src={asset("/brand/dhara-naturals-logo-light-transparent.png")} width={909} height={782} className={cn("h-auto w-full max-w-full aspect-[909/794] object-contain",surface==="theme"?"block dark:hidden":"block")} fetchPriority={priority?"high":"auto"} data-brand-variant="light"/>}
  {surface!=="light"&&<img {...shared} alt={BRAND_ALT} src={asset("/brand/dhara-naturals-logo-dark-transparent.png")} width={909} height={794} className={cn("h-auto w-full max-w-full aspect-[909/794] object-contain",surface==="theme"?"hidden dark:block":"block")} fetchPriority={priority?"auto":"low"} data-brand-variant="dark"/>}
 </span>;
}

/** Header-only horizontal lockup. Build-generated from the approved
 * theme PNGs; the footer and account dialogs retain their stacked marks. */
export function HeaderLogo({compact=false}:{compact?:boolean}={}){
 const available=process.env.NEXT_PUBLIC_DHARA_HEADER_LOGOS==="1";
 const size=cn("block w-[min(44vw,176px)] max-w-full",compact?"sm:w-[180px] lg:w-[192px]":"sm:w-[200px] lg:w-[236px]");
 if(!available)return <OfficialLogo priority className="w-[64px] sm:w-[70px]"/>;
 const shared={width:960,height:252,loading:"eager" as const,decoding:"async" as const,"data-brand-artwork":"official","data-brand-layout":"horizontal"};
 return <span className={size} data-header-logo="horizontal">
  <img {...shared} alt={BRAND_ALT} src={asset("/brand/dhara-header-light.webp")} fetchPriority="high" className="block h-auto w-full max-h-16 object-contain dark:hidden" data-brand-variant="light"/>
  <img {...shared} alt={BRAND_ALT} src={asset("/brand/dhara-header-dark.webp")} fetchPriority="auto" className="hidden h-auto w-full max-h-16 object-contain dark:block" data-brand-variant="dark"/>
 </span>;
}
