import { cn } from "@/lib/utils";

export function LogoMark({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 64 64"
      xmlns="http://www.w3.org/2000/svg"
      className={cn("h-9 w-9", className)}
      aria-hidden="true"
    >
      <defs>
        <linearGradient id="dhara-g" x1="0" y1="0" x2="0.65" y2="1">
          <stop offset="0" stopColor="#5B3A17" />
          <stop offset="0.55" stopColor="#9A6A2C" />
          <stop offset="1" stopColor="#E0AA4A" />
        </linearGradient>
      </defs>
      <path
        d="M32 4 C32 4 12 26 12 41 A20 20 0 0 0 52 41 C52 26 32 4 32 4 Z"
        fill="url(#dhara-g)"
      />
      <path
        d="M18 40 A14.5 14.5 0 0 0 24 51.5"
        fill="none"
        stroke="#F8F5EC"
        strokeOpacity="0.35"
        strokeWidth="2.4"
        strokeLinecap="round"
      />
      <g transform="rotate(-38 32 33)">
        <path
          d="M32 21 C24.5 27 24.5 41 32 47 C39.5 41 39.5 27 32 21 Z"
          fill="#F8F5EC"
        />
        <path
          d="M32 21 C32 28 32 40 32 47"
          fill="none"
          stroke="#4A2D17"
          strokeWidth="1.6"
          strokeLinecap="round"
        />
        <path
          d="M32 46 Q31 52 28.5 55"
          fill="none"
          stroke="#4A2D17"
          strokeWidth="1.6"
          strokeLinecap="round"
        />
      </g>
    </svg>
  );
}

export function Logo({
  className,
  compact = false,
}: {
  className?: string;
  compact?: boolean;
}) {
  return (
    <span className={cn("inline-flex items-center gap-2.5", className)}>
      <LogoMark />
      {!compact && (
        <span className="flex flex-col leading-none">
          <span className="font-display text-[1.35rem] font-semibold tracking-tight text-foreground">
            Dhara
          </span>
          <span className="text-[0.62rem] font-semibold uppercase tracking-[0.28em] text-gold-dark">
            Naturals
          </span>
        </span>
      )}
    </span>
  );
}
