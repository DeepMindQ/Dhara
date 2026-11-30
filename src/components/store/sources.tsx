"use client";

import { motion } from "framer-motion";
import { Badge } from "@/components/ui/badge";
import { MapPin } from "lucide-react";

const sources = [
  {
    place: "Anantapur — Khadiri & Lepakshi",
    what: "Groundnuts",
    note: "Red-soil groundnuts, sun-dried on jute mats",
    tint: "from-leaf-dark to-leaf",
    chip: "bg-secondary text-leaf-dark",
  },
  {
    place: "Tiptur",
    what: "Coconut, sunflower, safflower",
    note: "Copra & kurudi mix — sulphur free",
    tint: "from-gold-dark to-gold",
    chip: "bg-accent text-accent-foreground",
  },
  {
    place: "Vijayawada",
    what: "Sesame, nuvupappu, jaggery",
    note: "White & black sesame, chemical-free jaggery",
    tint: "from-sky-teal to-emerald-400",
    chip: "bg-sky-teal/10 text-sky-teal",
  },
  {
    place: "Hyderabad",
    what: "Castor, black mustard",
    note: "Household staples, pure pressed",
    tint: "from-coral to-orange-400",
    chip: "bg-coral/10 text-coral",
  },
  {
    place: "Guntur",
    what: "Multi-floral honey",
    note: "Raw, unpasteurised, single apiary",
    tint: "from-gold-dark to-amber-300",
    chip: "bg-accent text-accent-foreground",
  },
  {
    place: "Partner farms",
    what: "Bilona ghee",
    note: "Hand-churned from cultured butter",
    tint: "from-leaf-dark to-sky-teal",
    chip: "bg-secondary text-leaf-dark",
  },
];

export function Sources() {
  return (
    <section id="sources" className="scroll-mt-24 py-14 sm:py-20">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <motion.div
          initial={{ opacity: 0, y: 18 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: 0.4 }}
          transition={{ duration: 0.5 }}
          className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between"
        >
          <div>
            <Badge className="gap-1.5 rounded-full border-transparent bg-coral px-3.5 py-1.5 text-[0.66rem] font-bold uppercase tracking-[0.16em] text-white">
              Traceability
            </Badge>
            <h2 className="mt-3 font-display text-3xl font-semibold tracking-tight text-forest sm:text-4xl">
              Know where every drop comes from
            </h2>
            <p className="mt-2 max-w-xl text-sm leading-relaxed text-muted-foreground sm:text-[0.95rem]">
              Each product carries its farm and method. This is the map — no
              anonymous supply chains.
            </p>
          </div>
        </motion.div>

        <motion.ul
          className="mt-9 grid gap-4 sm:grid-cols-2 lg:grid-cols-3"
          initial="initial"
          whileInView="animate"
          viewport={{ once: true, amount: 0.25 }}
          transition={{ staggerChildren: 0.08 }}
        >
          {sources.map((s) => (
            <motion.li
              key={s.place}
              variants={{ initial: { opacity: 0, y: 18 }, animate: { opacity: 1, y: 0 } }}
              transition={{ duration: 0.45 }}
              className="group relative overflow-hidden rounded-2xl border border-border/70 bg-card p-5 transition-all hover:-translate-y-1 hover:shadow-[0_18px_36px_-18px_rgba(10,59,38,0.3)]"
            >
              <div
                className={`absolute inset-x-0 top-0 h-1.5 bg-gradient-to-r ${s.tint}`}
                aria-hidden="true"
              />
              <p className={`flex w-fit items-center gap-1.5 rounded-full px-2.5 py-1 text-[0.68rem] font-bold uppercase tracking-wider ${s.chip}`}>
                <MapPin className="h-3.5 w-3.5" aria-hidden="true" />
                {s.place}
              </p>
              <h3 className="mt-3 font-display text-lg font-semibold text-forest">
                {s.what}
              </h3>
              <p className="mt-1 text-[0.82rem] leading-relaxed text-muted-foreground">
                {s.note}
              </p>
            </motion.li>
          ))}
        </motion.ul>
      </div>
    </section>
  );
}
