"use client";

import { motion } from "framer-motion";
import {
  MapPin,
  Sun,
  Cog,
  Droplets,
  PackageCheck,
  BadgeCheck,
  ArrowDown,
} from "lucide-react";

/* The Ganuga Method — how every Dhara bottle is made.
   The walnut-timber anchor zone: six steps on a wooden timeline. */

const STEPS = [
  {
    icon: MapPin,
    title: "Single-origin sourcing",
    body: "Seeds arrive from farms we can name — groundnut from Anantapur (Khadiri & Lepakshi), coconut from Tiptur, sesame from Vijayawada, honey from Guntur's wild blossoms.",
    chip: "6 named regions",
  },
  {
    icon: Sun,
    title: "Sun-drying on jute mats",
    body: "Every batch dries naturally under the open sun, the way it has been done for generations. No machine driers, no gas-fired ovens, no shortcuts.",
    chip: "0 machine heat",
  },
  {
    icon: Cog,
    title: "The wooden ganuga press",
    body: "Seeds are fed slowly into a wooden గానుగ (ganuga) and pressed as it turns. Wood never scorches the oil the way metal ghani walls can — the oil stays below 40°C throughout.",
    chip: "Below 40°C",
  },
  {
    icon: Droplets,
    title: "Natural sedimentation",
    body: "The pressed oil rests for days so the seed particles settle on their own, then passes through cloth — never through bleaching clays, deodorisers or filters that strip character.",
    chip: "3–5 days patience",
  },
  {
    icon: PackageCheck,
    title: "Small-batch bottling",
    body: "Filled and capped in small runs, each bottle carrying its batch code. What leaves the mill this week was a seed lot three weeks ago.",
    chip: "Batch-coded bottles",
  },
  {
    icon: BadgeCheck,
    title: "Purity check before dispatch",
    body: "Every batch is checked against FSSAI norms for adulteration before it ships — and our standing promise: 100% pure or fully refunded.",
    chip: "100% or refunded",
  },
];

export function Method() {
  return (
    <section
      id="method"
      className="relative scroll-mt-24 overflow-hidden bg-espresso py-16 text-cream wood-grain sm:py-24"
      aria-label="How we process oil — the Ganuga Method"
    >
      {/* brass light from above */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 h-1 bg-gradient-to-r from-transparent via-gold/80 to-transparent"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-40 left-1/2 h-[30rem] w-[44rem] -translate-x-1/2 rounded-full bg-gold/10 blur-[120px]"
      />

      <div className="relative mx-auto max-w-5xl px-4 sm:px-6 lg:px-8">
        {/* heading */}
        <div className="mx-auto max-w-2xl text-center">
          <span className="inline-flex items-center gap-2 rounded-full border border-gold/45 bg-gold/10 px-4 py-1.5 text-[0.66rem] font-bold uppercase tracking-[0.2em] text-gold-light">
            <span className="font-telugu text-[0.8rem] font-semibold" lang="te">
              గానుగ
            </span>
            The Ganuga Method
          </span>
          <h2 className="mt-4 font-display text-3xl font-semibold tracking-tight sm:text-4xl">
            <span className="gold-text">From seed to bottle,</span> the slow way.
          </h2>
          <p className="mt-3 text-sm leading-relaxed text-cream/80 sm:text-[0.95rem]">
            No refineries, no solvent tanks, no bleach. Six deliberate steps —
            the same ones your grandmother's village mill used, only with batch
            codes and lab checks added.
          </p>
        </div>

        {/* the wooden timeline */}
        <ol className="relative mx-auto mt-14 max-w-3xl">
          {/* center / left spine */}
          <span
            aria-hidden="true"
            className="absolute left-[1.4rem] top-2 bottom-8 w-px bg-gradient-to-b from-gold/70 via-gold/30 to-transparent sm:left-1/2"
          />

          {STEPS.map((s, i) => {
            const left = i % 2 === 0;
            return (
              <li key={s.title} className="relative pb-10 last:pb-0">
                <motion.div
                  initial={{ opacity: 0, x: left ? -28 : 28, y: 8 }}
                  whileInView={{ opacity: 1, x: 0, y: 0 }}
                  viewport={{ once: true, amount: 0.4 }}
                  transition={{ duration: 0.55, ease: [0.22, 1, 0.36, 1] }}
                  className="flex items-start gap-4 sm:grid sm:grid-cols-[1fr_auto_1fr] sm:gap-0"
                >
                  {/* card — left column on even rows */}
                  <div
                    className={`order-2 sm:order-none ${
                      left
                        ? "sm:col-start-3 sm:pl-8"
                        : "sm:col-start-1 sm:col-span-1 sm:pr-8 sm:text-right"
                    } w-full`}
                  >
                    <div className="rounded-2xl border border-gold/25 bg-espresso-deep/60 p-5 backdrop-blur-sm transition-colors duration-300 hover:border-gold/45">
                      <h3 className="font-display text-[1.02rem] font-semibold text-gold-light">
                        {s.title}
                      </h3>
                      <p className="mt-1.5 text-[0.82rem] leading-relaxed text-cream/80">
                        {s.body}
                      </p>
                      <span
                        className={`mt-3 inline-flex items-center rounded-full border border-gold/40 bg-gold/10 px-2.5 py-0.5 text-[0.62rem] font-bold uppercase tracking-widest text-gold ${
                          left ? "" : "sm:ml-auto"
                        }`}
                      >
                        {s.chip}
                      </span>
                    </div>
                  </div>

                  {/* brass medallion node */}
                  <div className="order-1 sm:order-none sm:col-start-2 sm:row-start-1 sm:mx-auto sm:self-start">
                    <span className="relative flex h-11 w-11 items-center justify-center rounded-full border-2 border-gold/70 bg-gradient-to-b from-gold-light via-gold to-gold-dark shadow-[0_0_0_5px_rgba(41,30,15,1),0_10px_24px_-8px_rgba(0,0,0,0.8)]">
                      <s.icon className="h-5 w-5 text-espresso-deep" aria-hidden="true" />
                      <span
                        aria-hidden="true"
                        className="absolute -right-1.5 -top-1.5 flex h-5 w-5 items-center justify-center rounded-full bg-espresso-deep text-[0.58rem] font-bold text-gold-light ring-1 ring-gold/50"
                      >
                        {i + 1}
                      </span>
                    </span>
                  </div>

                  {/* spacer for the opposite column */}
                  <div
                    aria-hidden="true"
                    className={`hidden sm:block ${
                      left ? "sm:col-start-1" : "sm:col-start-3"
                    }`}
                  />
                </motion.div>
              </li>
            );
          })}
        </ol>

        {/* closing link to the comparison */}
        <motion.div
          initial={{ opacity: 0, y: 14 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true }}
          transition={{ duration: 0.5 }}
          className="mx-auto mt-6 flex max-w-xl flex-col items-center gap-3 text-center"
        >
          <a
            href="#compare"
            className="btn-sheen inline-flex h-11 items-center gap-2 rounded-full bg-primary px-7 text-sm font-bold text-primary-foreground shadow-[0_10px_24px_-8px_rgba(0,0,0,0.6),inset_0_-2px_0_rgba(0,0,0,0.25)] transition-all hover:-translate-y-0.5 hover:bg-leaf-dark"
          >
            See how wood-pressed beats refined
            <ArrowDown className="h-4 w-4" aria-hidden="true" />
          </a>
          <p className="text-[0.72rem] font-semibold uppercase tracking-[0.18em] text-cream/60">
            The honest comparison
          </p>
        </motion.div>
      </div>
    </section>
  );
}
