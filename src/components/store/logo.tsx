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

/** The original merchant PDF artwork, rasterised and cropped only to remove page whitespace.
 * Keep the white artwork background for correct contrast in both existing themes. */
export function OfficialLogo({className,priority=false}:{className?:string;priority?:boolean}){
 return <img src={asset("/brand/dhara-official-logo.webp")} alt="Dhara Naturals — A Unit of Eaglefleet Exim — Rooted In Purity" width={360} height={188} className={cn("block h-auto max-w-full rounded-sm bg-white object-contain",className)} loading={priority?"eager":"lazy"} fetchPriority={priority?"high":"auto"} decoding="async" data-brand-artwork="official"/>;
}
