"use client";

import { motion } from "framer-motion";
import { Badge } from "@/components/ui/badge";
import { asset } from "@/lib/asset";
import { Sun, Droplets, HandHeart } from "lucide-react";

const practices = [
  {
    icon: Sun,
    tint: "border-gold/30 bg-gold/10 text-gold-dark",
    title: "Sun-dried, always",
    body: "Seeds and copra rest on jute mats under open sun for days — no hot-air driers, no shortcuts. The sun decides the batch.",
  },
  {
    icon: Droplets,
    tint: "border-leaf/30 bg-leaf/10 text-leaf-dark",
    title: "Slow-pressed in small runs",
    body: (
      <>
        Our wooden ganuga — <span className="font-telugu" lang="te">గానుగ</span> —
        turns slow below 40°C so the oils keep their aroma, colour and
        nutrients. Low yield, full character.
      </>
    ),
  },
  {
    icon: HandHeart,
    tint: "border-coral/30 bg-coral/10 text-coral",
    title: "Fair to the farmer",
    body: "We buy directly from named farms and farmer families — Anantapur, Tiptur, Vijayawada, Guntur, Hyderabad — at fair prices.",
  },
];

export function Story() {
  return (
    <section id="story" className="relative scroll-mt-24 overflow-hidden bg-background py-16 sm:py-24">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -right-32 top-0 h-[26rem] w-[26rem] rounded-full bg-gold/10 blur-[120px]"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -left-24 bottom-0 h-[22rem] w-[22rem] rounded-full bg-leaf/10 blur-[110px]"
      />

      <div className="relative mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="grid items-center gap-12 lg:grid-cols-2 lg:gap-20">
          <motion.div
            className="relative order-2 lg:order-1"
            initial={{ opacity: 0, x: -24 }}
            whileInView={{ opacity: 1, x: 0 }}
            viewport={{ once: true, amount: 0.3 }}
            transition={{ duration: 0.6 }}
          >
            <div className="absolute -inset-4 -z-10 rounded-[2.5rem] bg-gradient-to-br from-leaf/15 to-gold/12 blur-xl" aria-hidden="true" />
            <div className="overflow-hidden rounded-[2rem] border border-border shadow-[0_28px_60px_-30px_rgba(59,44,24,0.45)]">
              <img
                src={asset("/brand/story.png")}
                alt="Seeds and copra drying on woven jute mats under the sun in a rural courtyard"
                className="h-[300px] w-full object-cover sm:h-[400px]"
                loading="lazy"
              />
            </div>
            <div className="absolute -bottom-5 right-6 rounded-2xl border border-leaf/30 bg-gradient-to-br from-leaf to-leaf-dark px-5 py-4 shadow-xl">
              <p className="font-display text-xl font-semibold text-cream">6</p>
              <p className="text-[0.66rem] font-bold uppercase tracking-wider text-cream/80">
                source regions
              </p>
            </div>
          </motion.div>

          <motion.div
            className="order-1 lg:order-2"
            initial={{ opacity: 0, x: 24 }}
            whileInView={{ opacity: 1, x: 0 }}
            viewport={{ once: true, amount: 0.3 }}
            transition={{ duration: 0.6 }}
          >
            <Badge className="gap-1.5 rounded-full border-leaf/40 bg-accent px-3 py-1 text-[0.66rem] font-bold uppercase tracking-[0.16em] text-leaf-dark">
              Our story
            </Badge>
            <h2 className="mt-3 font-display text-3xl font-semibold leading-tight tracking-tight text-forest sm:text-4xl">
              <span className="italic text-leaf-dark">Dhara</span> means flow — and we
              let everything flow slowly.
            </h2>
            <p className="mt-5 max-w-lg text-[0.95rem] leading-relaxed text-forest/80">
              Dhara Naturals began at a family kitchen table, frustrated that
              store-bought oils all tasted the same. We went back to what our
              grandmothers knew: seeds dried under the sun, pressed slow in a
              wooden ganuga, ghee churned by hand the bilona way. No refining,
              no blending, no preservatives — just the harvest, honestly
              bottled.
            </p>

            <ul className="mt-8 flex flex-col gap-6">
              {practices.map((p) => (
                <li key={p.title} className="flex gap-4">
                  <span className={`mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border ${p.tint}`}>
                    <p.icon className="h-5 w-5" aria-hidden="true" />
                  </span>
                  <div>
                    <h3 className="text-[0.95rem] font-semibold text-forest">{p.title}</h3>
                    <p className="mt-1 max-w-md text-[0.83rem] leading-relaxed text-muted-foreground">
                      {p.body}
                    </p>
                  </div>
                </li>
              ))}
            </ul>
          </motion.div>
        </div>
      </div>
    </section>
  );
}
