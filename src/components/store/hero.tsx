"use client";

import {PREVIEW_STORE,whatsappLink,type PublicStore} from "@/lib/public-store";
import * as React from "react";
import { motion } from "framer-motion";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { asset } from "@/lib/asset";
import {mediaUrl} from "@/lib/website-cms";
import { STORE_RATING } from "@/lib/social";
import { Sun, Droplets, Leaf, Star, BadgeCheck, Truck, MessageCircle } from "lucide-react";

const stats = [
  { icon: Sun, value: "13", label: "Single-origin products", tint: "text-gold-dark bg-gold/10 border-gold/30" },
  { icon: Droplets, value: "8", label: "Slow-pressed oils", tint: "text-leaf-dark bg-leaf/10 border-leaf/30" },
  { icon: Leaf, value: "6", label: "Named source regions", tint: "text-sky-teal bg-sky-teal/10 border-sky-teal/30" },
];

const fadeUp = {
  initial: { opacity: 0, y: 24 },
  animate: { opacity: 1, y: 0 },
};

/* hexagon clip (pointy top/bottom — the poster emblem shape) */
const HEX = "polygon(50% 0%, 100% 25%, 100% 75%, 50% 100%, 0% 75%, 0% 25%)";

export function Hero({info=PREVIEW_STORE,title="",description="",image,showStory=true}:{info?:PublicStore;title?:string;description?:string;image?:{mediaId:string;alt:string};showStory?:boolean}) {
  return (
    <section id="top" className="relative overflow-hidden bg-background">
      {/* morning light: soft green & amber halos on linen */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -left-40 -top-56 h-[34rem] w-[34rem] rounded-full bg-leaf/12 blur-[130px] animate-glow-slow"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -bottom-48 -right-32 h-[32rem] w-[32rem] rounded-full bg-gold/10 blur-[140px]"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-24 left-[18%] h-[46rem] w-[16rem] rotate-[16deg] bg-gradient-to-b from-gold/8 via-gold/3 to-transparent blur-2xl"
      />
      {/* top hairline */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-leaf-dark/40 to-transparent"
      />

      <div className="relative mx-auto max-w-7xl px-4 pb-16 pt-12 sm:px-6 sm:pt-16 lg:px-8 lg:pb-24 lg:pt-20">
        <div className="grid items-center gap-12 lg:grid-cols-[1.05fr_0.95fr] lg:gap-14">
          <motion.div
            className="flex flex-col items-start"
            initial="initial"
            animate="animate"
            transition={{ staggerChildren: 0.12 }}
          >
            {/* sage ribbon eyebrow — NOT JUST OIL */}
            <motion.div variants={fadeUp} transition={{ duration: 0.5 }}>
              <span className="relative inline-flex items-center gap-2 overflow-hidden rounded-full border border-leaf/40 bg-accent px-4 py-1.5 shadow-[inset_0_1px_0_rgba(255,255,255,0.7)]">
                <span
                  aria-hidden="true"
                  className="absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-leaf/50 to-transparent"
                />
                <span className="font-telugu text-[0.78rem] font-semibold text-leaf-dark" lang="te">
                  గానుగ నూనె
                </span>
                <span className="h-3 w-px bg-leaf/40" aria-hidden="true" />
                <span className="shimmer-gold text-[0.7rem] font-bold uppercase tracking-[0.3em]">
                  Not just oil
                </span>
              </span>
            </motion.div>

            <motion.h1
              variants={fadeUp}
              transition={{ duration: 0.55 }}
              className="mt-6 font-display text-[2.6rem] font-semibold leading-[1.04] tracking-tight text-forest sm:text-5xl lg:text-[4.1rem]"
            >
              {title||<>A legacy<br/>of <em className="font-display italic font-medium text-leaf-dark">purity.</em></>}
            </motion.h1>

            <motion.p
              variants={fadeUp}
              transition={{ duration: 0.5 }}
              className="mt-4 font-cinzel text-[0.8rem] font-semibold uppercase tracking-[0.26em] text-gold-dark sm:text-[0.92rem]"
            >
              Extracted slowly · Crafted naturally · Delivered pure
            </motion.p>

            <motion.p
              variants={fadeUp}
              transition={{ duration: 0.5 }}
              className="mt-4 max-w-xl text-[0.95rem] leading-relaxed text-forest/80 sm:text-base"
            >
              {description||<>From the red soils of Anantapur to the coconut groves of Tiptur —
              seeds dried under open sun, then pressed slow in a wooden{" "}
              <span className="font-telugu font-semibold text-leaf-dark" lang="te">గానుగ</span>{" "}
              (ganuga) turned below 40°C, and bottled with nothing added.
              Ghee churned the bilona way, honey raw from the wild blossoms
              of Guntur.</>}
            </motion.p>

            {process.env.NEXT_PUBLIC_BACKEND!=="1"&&(            <motion.p
              variants={fadeUp}
              transition={{ duration: 0.5 }}
              className="mt-5 flex flex-wrap items-center gap-x-2 gap-y-1 text-[0.8rem] font-semibold text-leaf-dark"
            >
              <span className="inline-flex items-center gap-0.5">
                {[1, 2, 3, 4, 5].map((i) => (
                  <Star
                    key={i}
                    className={
                      i <= Math.round(STORE_RATING.avg)
                        ? "h-3.5 w-3.5 fill-gold text-gold"
                        : "h-3.5 w-3.5 fill-transparent text-gold/40"
                    }
                    aria-hidden="true"
                  />
                ))}
              </span>
              <span className="text-forest">
                {STORE_RATING.avg.toFixed(1)} average · {STORE_RATING.count}{" "}
                verified kitchen reviews
              </span>
            </motion.p>)}


            <motion.div
              variants={fadeUp}
              transition={{ duration: 0.5 }}
              className="mt-8 flex flex-wrap items-center gap-3"
            >
              <Button
                asChild
                size="lg"
                className="btn-sheen h-12 rounded-full bg-primary px-8 text-[0.95rem] font-bold text-primary-foreground shadow-[0_10px_26px_-8px_rgba(46,91,60,0.55),inset_0_-3px_0_rgba(0,0,0,0.22)] transition-all hover:-translate-y-0.5 hover:bg-leaf-dark hover:shadow-[0_16px_34px_-10px_rgba(46,91,60,0.7),inset_0_-3px_0_rgba(0,0,0,0.22)] active:translate-y-0 active:shadow-[inset_0_2px_6px_rgba(0,0,0,0.28)]"
              >
                <a href="#shop">
                  Shop the harvest
                  <Leaf className="ml-1 h-4 w-4" aria-hidden="true" />
                </a>
              </Button>
              {showStory&&<Button
                asChild
                variant="outline"
                size="lg"
                className="h-12 rounded-full border-espresso/30 bg-secondary px-8 text-[0.95rem] font-semibold text-secondary-foreground shadow-[inset_0_1px_0_rgba(255,255,255,0.6)] transition-all hover:-translate-y-0.5 hover:border-espresso/60 hover:bg-sand"
              >
                <a href="#story">Meet the farmers</a>
              </Button>}
            </motion.div>

            <motion.ul
              variants={fadeUp}
              transition={{ duration: 0.5 }}
              className="mt-4 flex flex-wrap items-center gap-x-5 gap-y-2 text-[0.78rem] font-semibold text-forest/85"
            >
              <li className="inline-flex items-center gap-1.5">
                <BadgeCheck className="h-4 w-4 text-leaf-dark" aria-hidden="true" />
                100% pure or fully refunded
              </li>
              <li className="inline-flex items-center gap-1.5">
                <Truck className="h-4 w-4 text-leaf-dark" aria-hidden="true" />
                {info.deliveryNote}
              </li>
              {info.whatsapp&&<li>
                <a
                  href={whatsappLink(info.whatsapp)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 underline decoration-leaf/40 underline-offset-4 transition-colors hover:text-leaf-dark"
                >
                  <MessageCircle className="h-4 w-4 text-leaf-dark" aria-hidden="true" />
                  Order on WhatsApp
                </a>
              </li>}
            </motion.ul>

            <motion.dl
              variants={fadeUp}
              transition={{ duration: 0.5 }}
              className="mt-10 grid w-full grid-cols-3 gap-3 sm:gap-4"
            >
              {stats.map((s) => (
                <div
                  key={s.label}
                  className="rounded-2xl border border-border bg-card p-4 shadow-[0_8px_22px_-14px_rgba(59,44,24,0.25)] transition-colors hover:border-leaf/35"
                >
                  <span
                    className={`inline-flex h-8 w-8 items-center justify-center rounded-full border ${s.tint}`}
                  >
                    <s.icon className="h-4 w-4" aria-hidden="true" />
                  </span>
                  <dd className="mt-2.5 font-display text-2xl font-semibold text-forest sm:text-3xl">
                    {s.value}
                  </dd>
                  <dt className="mt-0.5 text-[0.66rem] font-semibold uppercase tracking-wide text-forest/70 sm:text-[0.72rem]">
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
            {/* hexagon frame: gold edge + warm timber face */}
            <div
              className="relative animate-float-slow"
              style={{ clipPath: HEX, background: "linear-gradient(160deg,#e8d9ae,#a87c3e 55%,#e8d9ae)" }}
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
                  src={image?.mediaId?mediaUrl(image.mediaId):asset("/brand/emblem-hex.webp")}
                  alt={image?.mediaId?image.alt:"The Dhara emblem — a golden oil drop splashing into a wooden bowl beside a traditional wooden press, framed in a hexagon of gold"}
                  className="block w-full object-contain p-4 brightness-115 contrast-105 saturate-110 drop-shadow-[0_18px_28px_rgba(59,44,24,0.4)]"
                  loading="eager"
                  fetchPriority="high"
                  decoding="async"
                />
              </div>
            </div>

            {/* engraved corner brackets around the hexagon */}
            {["-top-3 -left-3", "-top-3 -right-3", "-bottom-3 -left-3", "-bottom-3 -right-3"].map(
              (pos) => (
                <span
                  key={pos}
                  aria-hidden="true"
                  className={`pointer-events-none absolute ${pos} h-6 w-6 border-gold/70`}
                  style={{ borderTopWidth: 2, borderLeftWidth: 2, borderRightWidth: 0, borderBottomWidth: 0 }}
                />
              )
            )}

            {/* floating origin chips — morning-card style */}
            <div className="absolute -left-4 top-16 hidden rotate-[-4deg] items-center gap-2.5 rounded-2xl border border-border bg-card/95 px-4 py-3 shadow-[0_16px_36px_-18px_rgba(59,44,24,0.45)] backdrop-blur sm:flex lg:-left-8">
              <span className="flex h-9 w-9 items-center justify-center rounded-full border border-gold/40 bg-gold/10 text-gold-dark">
                <Sun className="h-4 w-4" aria-hidden="true" />
              </span>
              <span>
                <span className="block font-display text-sm font-semibold text-forest">
                  Groundnut, Anantapur
                </span>
                <span className="block text-[0.68rem] font-semibold uppercase tracking-wider text-forest/70">
                  Wood-pressed oil
                </span>
              </span>
            </div>
            <div className="absolute -right-3 bottom-14 hidden rotate-[3deg] items-center gap-2 rounded-2xl border border-border bg-card/95 px-4 py-3 shadow-[0_16px_36px_-18px_rgba(59,44,24,0.45)] backdrop-blur sm:flex lg:-right-6">
              <span className="flex h-8 w-8 items-center justify-center rounded-full border border-leaf/40 bg-leaf/10 text-leaf-dark">
                <Star className="h-4 w-4" aria-hidden="true" />
              </span>
              <span>
                <span className="block text-sm font-semibold text-forest">
                  Bilona ghee
                </span>
                <span className="block text-[0.68rem] font-medium uppercase tracking-wider text-forest/75">
                  hand-churned
                </span>
              </span>
            </div>
          </motion.div>
        </div>

        {/* bottom botanical strip */}
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ duration: 0.8, delay: 0.5 }}
          className="mt-14 flex items-center gap-4"
          aria-hidden="true"
        >
          <span className="rule-diamond flex-1" />
          <span className="font-cinzel text-[0.68rem] font-bold uppercase tracking-[0.42em] text-gold-dark">
            Wood pressed oils
          </span>
          <span className="rule-diamond flex-1" />
        </motion.div>
      </div>
    </section>
  );
}
