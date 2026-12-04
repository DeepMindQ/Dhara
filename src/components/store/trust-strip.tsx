"use client";

import { motion } from "framer-motion";
import { Sun, Droplets, ShieldCheck, Truck } from "lucide-react";

const ASSURANCES = [
  {
    icon: Sun,
    tint: "bg-gold/15 text-gold-dark",
    title: "Sun-dried, always",
    body: "Seeds dry naturally on jute mats — no machine driers, no shortcuts.",
  },
  {
    icon: Droplets,
    tint: "bg-secondary text-leaf-dark",
    title: "Slow-pressed below 40°C",
    body: "The wooden ganuga turns gently, keeping aroma, colour and nutrients intact.",
  },
  {
    icon: ShieldCheck,
    tint: "bg-sky-teal/10 text-sky-teal",
    title: "Sulphur-free & pure",
    body: "No preservatives, no blending, no refining — the harvest, honestly bottled.",
  },
  {
    icon: Truck,
    tint: "bg-coral/10 text-coral",
    title: "Delivery options",
    body: "Delivery options confirmed at checkout.",
  },
];

export function TrustStrip({deliveryNote="Delivery options confirmed at checkout"}:{deliveryNote?:string}) {
  return (
    <section aria-label="Our promises" className="border-b border-border bg-accent/70">
      <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 sm:py-12 lg:px-8">
        <motion.ul
          className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4"
          initial="initial"
          whileInView="animate"
          viewport={{ once: true, amount: 0.3 }}
          transition={{ staggerChildren: 0.1 }}
        >
          {ASSURANCES.map((a) => (
            <motion.li
              key={a.title}
              variants={{ initial: { opacity: 0, y: 16 }, animate: { opacity: 1, y: 0 } }}
              transition={{ duration: 0.45 }}
              className="flex items-start gap-4 rounded-2xl border border-border/60 bg-card p-5 shadow-[0_2px_10px_-6px_rgba(74,45,23,0.15)] transition-all hover:-translate-y-0.5 hover:shadow-[0_14px_28px_-16px_rgba(74,45,23,0.3)]"
            >
              <span
                className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl ${a.tint}`}
              >
                <a.icon className="h-5 w-5" aria-hidden="true" />
              </span>
              <span>
                <span className="block font-display text-[1rem] font-semibold text-forest">
                  {a.title}
                </span>
                <span className="mt-1 block text-[0.8rem] leading-relaxed text-muted-foreground">
                  {a.icon===Truck?deliveryNote:a.body}
                </span>
              </span>
            </motion.li>
          ))}
        </motion.ul>
      </div>
    </section>
  );
}
