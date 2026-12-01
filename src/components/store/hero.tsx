"use client";

import * as React from "react";
import { motion } from "framer-motion";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { asset } from "@/lib/asset";
import { STORE_RATING } from "@/lib/social";
import { Leaf, Sun, Droplets, Sparkles, Star, BadgeCheck, Truck, MessageCircle } from "lucide-react";

const stats = [
  { icon: Sun, value: "13", label: "Single-origin products", tint: "text-gold bg-gold/15" },
  { icon: Droplets, value: "8", label: "Slow-pressed oils", tint: "text-leaf bg-leaf/15" },
  { icon: Leaf, value: "6", label: "Named source regions", tint: "text-sky-teal bg-sky-teal/15" },
];

const fadeUp = {
  initial: { opacity: 0, y: 24 },
  animate: { opacity: 1, y: 0 },
};

export function Hero() {
  return (
    <section id="top" className="relative overflow-hidden bg-forest text-cream wood-grain">
      {/* glowing color washes */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -left-32 -top-32 h-[28rem] w-[28rem] rounded-full bg-leaf/25 blur-[120px]"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -bottom-40 -right-24 h-[30rem] w-[30rem] rounded-full bg-gold/20 blur-[130px]"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 h-1 bg-gradient-to-r from-leaf via-gold to-coral"
      />

      <div className="relative mx-auto max-w-7xl px-4 pb-14 pt-12 sm:px-6 sm:pt-16 lg:px-8 lg:pb-20 lg:pt-20">
        <div className="grid items-center gap-12 lg:grid-cols-[1.05fr_1fr] lg:gap-16">
          <motion.div
            className="flex flex-col items-start"
            initial="initial"
            animate="animate"
            transition={{ staggerChildren: 0.12 }}
          >
            <motion.div variants={fadeUp} transition={{ duration: 0.5 }}>
              <Badge className="mb-6 gap-1.5 rounded-full border border-gold/40 bg-gold/10 px-3.5 py-1.5 text-[0.7rem] font-bold uppercase tracking-[0.14em] text-gold backdrop-blur">
                <span className="font-telugu" lang="te">
                  గానుగ నూనె
                </span>
                <span className="font-normal">·</span>
                <span>Ganuga-pressed · Farm-direct</span>
              </Badge>
            </motion.div>

            <motion.h1
              variants={fadeUp}
              transition={{ duration: 0.5 }}
              className="font-display text-4xl font-semibold leading-[1.06] tracking-tight text-cream sm:text-5xl lg:text-[3.6rem]"
            >
              Oils pressed the way{" "}
              <span className="relative mx-1 inline-block">
                <span className="relative z-10 italic text-gold">time</span>
                <svg
                  viewBox="0 0 120 12"
                  className="absolute -bottom-1 left-0 h-2.5 w-full"
                  aria-hidden="true"
                >
                  <path
                    d="M3 8 C 35 2, 80 2, 117 6"
                    fill="none"
                    stroke="#D9A13B"
                    strokeWidth="5"
                    strokeLinecap="round"
                    opacity="0.55"
                  />
                </svg>
              </span>{" "}
              intended.
            </motion.h1>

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

            <motion.p
              variants={fadeUp}
              transition={{ duration: 0.5 }}
              className="mt-2 max-w-xl text-base leading-relaxed text-cream/85 sm:text-lg"
            >
              From the red soils of Anantapur to the coconut groves of Tiptur —
              seeds dried under open sun, then pressed slow in a wooden{" "}
              <span className="font-telugu" lang="te">గానుగ</span>{" "}
              (ganuga) turned below 40°C, and bottled with nothing added.
              Ghee churned the bilona way, honey raw from the wild blossoms
              of Guntur.
            </motion.p>

            <motion.div
              variants={fadeUp}
              transition={{ duration: 0.5 }}
              className="mt-8 flex flex-wrap items-center gap-3"
            >
              <Button
                asChild
                size="lg"
                className="h-12 rounded-full bg-gradient-to-r from-gold-dark via-gold to-gold-dark px-7 text-[0.95rem] font-bold text-forest-deep shadow-[0_14px_34px_-10px_rgba(217,161,59,0.65)] transition-all hover:-translate-y-0.5 hover:shadow-[0_18px_40px_-10px_rgba(217,161,59,0.75)]"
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
                className="h-12 rounded-full border-cream/25 bg-cream/5 px-7 text-[0.95rem] font-semibold text-cream backdrop-blur transition-all hover:border-cream/40 hover:bg-cream/15"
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
                  className="rounded-2xl border border-cream/12 bg-cream/[0.06] p-4 backdrop-blur-sm transition-colors hover:bg-cream/10"
                >
                  <span
                    className={`inline-flex h-8 w-8 items-center justify-center rounded-full ${s.tint}`}
                  >
                    <s.icon className="h-4 w-4" aria-hidden="true" />
                  </span>
                  <dd className="mt-2.5 font-display text-2xl font-semibold text-cream sm:text-3xl">
                    {s.value}
                  </dd>
                  <dt className="mt-0.5 text-[0.66rem] font-semibold uppercase tracking-wide text-cream/80 sm:text-[0.72rem]">
                    {s.label}
                  </dt>
                </div>
              ))}
            </motion.dl>
          </motion.div>

          <motion.div
            className="relative"
            initial={{ opacity: 0, scale: 0.94 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ duration: 0.6, delay: 0.15 }}
          >
            <div
              className="absolute -inset-5 -z-10 rounded-[3rem] bg-gradient-to-br from-leaf/25 via-transparent to-gold/20 blur-2xl"
              aria-hidden="true"
            />
            <div className="relative overflow-hidden rounded-[2.2rem] border border-cream/15 shadow-[0_40px_80px_-30px_rgba(0,0,0,0.6)]">
              <img
                src={asset("/brand/ganuga.jpg")}
                alt="Traditional wooden ganuga oil press under a thatched roof — bullocks turning the timber pestle in a stone mortar"
                className="h-[300px] w-full object-cover sm:h-[420px] lg:h-[480px]"
                loading="eager"
              />
              <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-forest-deep/80 via-forest-deep/25 to-transparent p-5 pt-16">
                <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[0.8rem] font-semibold text-cream">
                  <Sparkles className="h-4 w-4 shrink-0 text-gold" aria-hidden="true" />
                  <span>
                    The wooden ganuga —{" "}
                    <span className="font-telugu" lang="te">గానుగ</span> — turns slow,
                    below 40°C
                  </span>
                </p>
              </div>
            </div>

            {/* floating chips */}
            <div className="absolute -left-3 top-6 hidden rotate-[-4deg] items-center gap-2.5 rounded-2xl border border-border/60 bg-card px-4 py-3 shadow-xl sm:flex lg:-left-5">
              <span className="flex h-9 w-9 items-center justify-center rounded-full bg-secondary text-leaf-dark">
                <Sparkles className="h-4 w-4" aria-hidden="true" />
              </span>
              <span>
                <span className="block font-display text-sm font-semibold text-forest">
                  Groundnut, Anantapur
                </span>
                <span className="block text-[0.68rem] font-semibold uppercase tracking-wider text-leaf-dark">
                  ₹400 / litre · solar dried
                </span>
              </span>
            </div>
            <div className="absolute -right-2 bottom-16 hidden rotate-[3deg] items-center gap-2 rounded-2xl border border-border/60 bg-card px-4 py-3 shadow-xl sm:flex lg:-right-4">
              <span className="flex h-8 w-8 items-center justify-center rounded-full bg-accent text-gold-dark">
                <Star className="h-4 w-4" aria-hidden="true" />
              </span>
              <span>
                <span className="block text-sm font-semibold text-forest">
                  Bilona ghee
                </span>
                <span className="block text-[0.68rem] font-medium uppercase tracking-wider text-muted-foreground">
                  hand-churned
                </span>
              </span>
            </div>
          </motion.div>
        </div>
      </div>
    </section>
  );
}
