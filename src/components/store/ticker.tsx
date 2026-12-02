import type { ReactNode } from "react";
import { STORE_RATING } from "@/lib/social";

const ITEMS: ReactNode[] = [
  "Sun-Dried",
  <>
    Ganuga Nune · <span className="font-telugu" lang="te">గానుగ నూనె</span>
  </>,
  "Wood-Pressed",
  <>
    {`${STORE_RATING.avg.toFixed(1)}\u2605 · ${STORE_RATING.count} verified reviews`}
  </>,
  "Subscribe & Save 10%",
  "Sulphur-Free",
  "Bilona Ghee",
  "Raw Honey",
  "No Preservatives",
  "Farm-Direct",
];

export function Ticker() {
  const row = [...ITEMS, ...ITEMS];
  return (
    <section
      aria-label="Our practices"
      className="relative overflow-hidden border-y border-gold/30 bg-espresso-deep py-4 wood-grain"
    >
      <div
        className="pointer-events-none absolute inset-y-0 left-0 z-10 w-24 bg-gradient-to-r from-espresso-deep via-espresso-deep/70 to-transparent"
        aria-hidden="true"
      />
      <div
        className="pointer-events-none absolute inset-y-0 right-0 z-10 w-24 bg-gradient-to-l from-espresso-deep via-espresso-deep/70 to-transparent"
        aria-hidden="true"
      />
      <div className="flex w-max animate-marquee items-center gap-8">
        {row.map((item, i) => (
          <span
            key={i}
            className="flex items-center gap-8 font-display text-lg font-semibold italic text-gold/90"
          >
            {item}
            <span className="h-1.5 w-1.5 rounded-full bg-leaf" aria-hidden="true" />
          </span>
        ))}
      </div>
    </section>
  );
}
