"use client";

import * as React from "react";
import { motion } from "framer-motion";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { asset } from "@/lib/asset";
import { STORE_RATING } from "@/lib/social";
import { Sun, Droplets, Leaf, Star, BadgeCheck, Truck, MessageCircle } from "lucide-react";

const stats = [
  { icon: Sun, value: "13", label: "Single-origin products", tint: "text-gold-light bg-gold/15 border-gold/35" },
  { icon: Droplets, value: "8", label: "Slow-pressed oils", tint: "text-leaf bg-leaf/15 border-leaf/35" },
  { icon: Leaf, value: "6", label: "Named source regions", tint: "text-sky-teal bg-sky-teal/15 border-sky-teal/35" },
];

const fadeUp = {
  initial: { opacity: 0, y: 24 },
  animate: { opacity: 1, y: 0 },
};

/* hexagon clip (pointy top/bottom — the poster emblem shape) */
const HEX = "polygon(50% 0%, 100% 25%, 100% 75%, 50% 100%, 0% 75%, 0% 25%)";

export function Hero() {
  return (
    <section id="top" className="relative overflow-hidden bg-espresso-deep text-cream wood-grain">
      {/* cellar light: amber glows + a shaft of window light */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -left-40 -top-56 h-[34rem] w-[34rem] rounded-full bg-gold/14 blur-[130px] animate-glow-slow"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -bottom-48 -right-32 h-[32rem] w-[32rem] rounded-full bg-leaf-dark/25 blur-[140px]"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-24 left-[18%] h-[46rem] w-[16rem] rotate-[16deg] bg-gradient-to-b from-gold/10 via-gold/4 to-transparent blur-2xl"
      />
      {/* engraved top rule */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 h-1 bg-gradient-to-r from-transparent via-gold to-transparent"
      />

      <div className="relative mx-auto max-w-7xl px-4 pb-16 pt-12 sm:px-6 sm:pt-16 lg:px-8 lg:pb-24 lg:pt-20">
        <div className="grid items-center gap-12 lg:grid-cols-[1.05fr_0.95fr] lg:gap-14">
          <motion.div
            className="flex flex-col items-start"
            initial="initial"
            animate="animate"
            transition={{ staggerChildren: 0.12 }}
          >
            {/* gold ribbon eyebrow — NOT JUST OIL */}
            <motion.div variants={fadeUp} transition={{ duration: 0.5 }}>
              <span className="relative inline-flex items-center gap-2 overflow-hidden rounded-full border border-gold/45 bg-gradient-to-r from-gold/15 via-gold/25 to-gold/15 px-4 py-1.5 shadow-[inset_0_1px_0_rgba(255,236,190,0.25)] backdrop-blur-sm">
                <span
                  aria-hidden="true"
                  className="absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-gold-light/70 to-transparent"
                />
                <span className="font-telugu text-[0.78rem] font-semibold text-gold-light" lang="te">
                  గానుగ నూనె
                </span>
                <span className="h-3 w-px bg-gold/50" aria-hidden="true" />
                <span className="shimmer-gold text-[0.7rem] font-bold uppercase tracking-[0.3em]">
                  Not just oil
                </span>
              </span>
            </motion.div>

            <motion.h1
              variants={fadeUp}
              transition={{ duration: 0.55 }}
              className="mt-6 font-display text-[2.6rem] font-semibold leading-[1.04] tracking-tight sm:text-5xl lg:text-[4.1rem]"
            >
              <span className="gold-text">A legacy</span>
              <br />
              <span className="gold-text">of purity.</span>
            </motion.h1>

            <motion.p
              variants={fadeUp}
              transition={{ duration: 0.5 }}
              className="mt-4 font-cinzel text-[0.8rem] font-semibold uppercase tracking-[0.26em] text-gold/90 sm:text-[0.92rem]"
            >
              Extracted slowly · Crafted naturally · Delivered pure
            </motion.p>

            <motion.p
              variants={fadeUp}
              transition={{ duration: 0.5 }}
              className="mt-4 max-w-xl text-[0.95rem] leading-relaxed text-cream/85 sm:text-base"
            >
              From the red soils of Anantapur to the coconut groves of Tiptur —
              seeds dried under open sun, then pressed slow in a wooden{" "}
              <span className="font-telugu text-gold-light" lang="te">గానుగ</span>{" "}
              (ganuga) turned below 40°C, and bottled with nothing added.
              Ghee churned the bilona way, honey raw from the wild blossoms
              of Guntur.
            </motion.p>

            <motion.p
              variants={fadeUp}
              transition={{ duration: 0.5 }}
              className="mt-5 flex flex-wrap items-center gap-x-2 gap-y-1 text-[0.8rem] font-semibold text-gold"
            >
              <span className="inline-flex items-center gap-0.5">
                {[1, 2, 3, 4, 5].map((i) => (
                  <Star
                    key={i}
                    className={
                      i <= Math.round(STORE_RATING.avg)
                        ? "h-3.5 w-3.5 fill-gold text-gold"
                        : "h-3.5 w-3.5 fill-transparent text-gold/50"
                    }
                    aria-hidden="true"
                  />
                ))}
              </span>
              <span className="text-cream">
                {STORE_RATING.avg.toFixed(1)} average · {STORE_RATING.count}{" "}
                verified kitchen reviews
              </span>
            </motion.p>

            <motion.div
              variants={fadeUp}
              transition={{ duration: 0.5 }}
              className="mt-8 flex flex-wrap items-center gap-3"
            >
              <Button
                asChild
                size="lg"
                className="btn-sheen h-12 rounded-full bg-gradient-to-r from-gold-dark via-gold to-gold-dark px-8 text-[0.95rem] font-bold text-espresso-deep shadow-[0_14px_34px_-10px_rgba(217,161,59,0.65)] transition-all hover:-translate-y-0.5 hover:shadow-[0_18px_44px_-10px_rgba(217,161,59,0.8)] active:translate-y-0"
              >
                <a href="#shop">
                  Shop the harvest
                  <Leaf className="ml-1 h-4 w-4" aria-hidden="true" />
                </a>
              </Button>
              <Button
                asChild
                variant="outline"
                size="lg"
                className="h-12 rounded-full border-gold/40 bg-gold/5 px-8 text-[0.95rem] font-semibold text-cream backdrop-blur transition-all hover:border-gold/70 hover:bg-gold/15"
              >
                <a href="#story">Meet the farmers</a>
              </Button>
            </motion.div>

            <motion.ul
              variants={fadeUp}
              transition={{ duration: 0.5 }}
              className="mt-4 flex flex-wrap items-center gap-x-5 gap-y-2 text-[0.78rem] font-semibold text-cream/85"
            >
              <li className="inline-flex items-center gap-1.5">
                <BadgeCheck className="h-4 w-4 text-gold" aria-hidden="true" />
                100% pure or fully refunded
              </li>
              <li className="inline-flex items-center gap-1.5">
                <Truck className="h-4 w-4 text-gold" aria-hidden="true" />
                COD · free delivery over ₹999
              </li>
              <li>
                <a
                  href="https://wa.me/919000000000?text=Hi%20Dhara%20Naturals!%20I%27d%20like%20to%20order%20your%20wood-pressed%20oils."
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 underline decoration-gold/40 underline-offset-4 transition-colors hover:text-gold"
                >
                  <MessageCircle className="h-4 w-4 text-gold" aria-hidden="true" />
                  Order on WhatsApp
                </a>
              </li>
            </motion.ul>

            <motion.dl
              variants={fadeUp}
              transition={{ duration: 0.5 }}
              className="mt-10 grid w-full grid-cols-3 gap-3 sm:gap-4"
            >
              {stats.map((s) => (
                <div
                  key={s.label}
                  className="rounded-2xl border border-gold/18 bg-cream/[0.045] p-4 backdrop-blur-sm transition-colors hover:border-gold/35 hover:bg-cream/[0.08]"
                >
                  <span
                    className={`inline-flex h-8 w-8 items-center justify-center rounded-full border ${s.tint}`}
                  >
                    <s.icon className="h-4 w-4" aria-hidden="true" />
                  </span>
                  <dd className="mt-2.5 font-display text-2xl font-semibold text-gold-light sm:text-3xl">
                    {s.value}
                  </dd>
                  <dt className="mt-0.5 text-[0.66rem] font-semibold uppercase tracking-wide text-cream/75 sm:text-[0.72rem]">
                    {s.label}
                  </dt>
                </div>
              ))}
            </motion.dl>
          </motion.div>

          {/* the golden hexagon — the brand emblem from the poster */}
          <motion.div
            className="relative mx-auto w-full max-w-[30rem]"
            initial={{ opacity: 0, scale: 0.92, y: 20 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            transition={{ duration: 0.8, delay: 0.15, ease: [0.22, 1, 0.36, 1] }}
          >
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-[-14%] glow-amber animate-glow-slow"
            />
            {/* hexagon frame: gold edge + warm cellar face */}
            <div
              className="relative animate-float-slow"
              style={{ clipPath: HEX, background: "linear-gradient(160deg,#f2d492,#b9862f 55%,#ffeec2)" }}
            >
              <div
                className="m-[7px] overflow-hidden"
                style={{
                  clipPath: HEX,
                  background:
                    "radial-gradient(130% 130% at 32% 18%, #43301a 0%, #33220f 45%, #221408 100%)",
                }}
              >
                <img
                  src={asset("/brand/emblem-hex.webp")}
                  alt="The Dhara emblem — a golden oil drop splashing into a wooden bowl beside a traditional wooden press, framed in a hexagon of gold"
                  className="block w-full object-contain p-4 brightness-115 contrast-105 saturate-110 drop-shadow-[0_18px_28px_rgba(0,0,0,0.55)]"
                  loading="eager"
                />
              </div>
            </div>

            {/* engraved corner brackets around the hexagon */}
            {["-top-3 -left-3", "-top-3 -right-3", "-bottom-3 -left-3", "-bottom-3 -right-3"].map(
              (pos) => (
                <span
                  key={pos}
                  aria-hidden="true"
                  className={`pointer-events-none absolute ${pos} h-6 w-6 border-gold/60`}
                  style={{ borderTopWidth: 2, borderLeftWidth: 2, borderRightWidth: 0, borderBottomWidth: 0 }}
                />
              )
            )}

            {/* floating wax-seal chips */}
            <div className="absolute -left-4 top-16 hidden rotate-[-4deg] items-center gap-2.5 rounded-2xl border border-gold/35 bg-espresso/95 px-4 py-3 shadow-[0_16px_36px_-14px_rgba(0,0,0,0.8)] backdrop-blur sm:flex lg:-left-8">
              <span className="flex h-9 w-9 items-center justify-center rounded-full border border-gold/40 bg-gold/15 text-gold">
                <Sun className="h-4 w-4" aria-hidden="true" />
              </span>
              <span>
                <span className="block font-display text-sm font-semibold text-gold-light">
                  Groundnut, Anantapur
                </span>
                <span className="block text-[0.68rem] font-semibold uppercase tracking-wider text-cream/70">
                  ₹400 / litre · solar dried
                </span>
              </span>
            </div>
            <div className="absolute -right-3 bottom-14 hidden rotate-[3deg] items-center gap-2 rounded-2xl border border-gold/35 bg-espresso/95 px-4 py-3 shadow-[0_16px_36px_-14px_rgba(0,0,0,0.8)] backdrop-blur sm:flex lg:-right-6">
              <span className="flex h-8 w-8 items-center justify-center rounded-full border border-gold/40 bg-gold/15 text-gold">
                <Star className="h-4 w-4" aria-hidden="true" />
              </span>
              <span>
                <span className="block text-sm font-semibold text-cream">
                  Bilona ghee
                </span>
                <span className="block text-[0.68rem] font-medium uppercase tracking-wider text-cream/75">
                  hand-churned
                </span>
              </span>
            </div>
          </motion.div>
        </div>

        {/* bottom engraved strip */}
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ duration: 0.8, delay: 0.5 }}
          className="mt-14 flex items-center gap-4"
          aria-hidden="true"
        >
          <span className="rule-diamond flex-1" />
          <span className="font-cinzel text-[0.68rem] font-bold uppercase tracking-[0.42em] text-gold/80">
            Wood pressed oils
          </span>
          <span className="rule-diamond flex-1" />
        </motion.div>
      </div>
    </section>
  );
}
