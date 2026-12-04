"use client";

import { motion } from "framer-motion";
import {
  FlaskConical,
  Thermometer,
  ShieldCheck,
  HandCoins,
  ArrowRight,
  Stamp,
} from "lucide-react";

/* Proof, not promises — the quality ledger. Structure follows industry
   best practice (per-batch checks, published norms, refund policy).
   Actual lab PDFs can be slotted in when the brand receives them. */

const CARDS = [
  {
    icon: FlaskConical,
    title: "Batch purity checks",
    body: "Every pressing batch is checked against FSSAI purity norms for adulteration before it is allowed to leave the mill.",
    meta: "Reports available on request",
  },
  {
    icon: Thermometer,
    title: "Cold-press verified",
    body: "Press temperature is watched on every run. The ganuga never crosses 40°C — what the label says is what the log says.",
    meta: "Logged per run",
  },
  {
    icon: ShieldCheck,
    title: "Zero-additive policy",
    body: "No preservatives, no antifoaming agents, no bleach. The ingredient list is one word long: the seed.",
    meta: "Nothing added, ever",
  },
  {
    icon: HandCoins,
    title: "The refund promise",
    body: "If any bottle ever fails a test you run on it, send it back — the full amount comes home to you. No forms, no debate.",
    meta: "100% pure or refunded",
  },
];

export function Purity() {
  return (
    <section
      id="purity"
      className="scroll-mt-24 bg-accent/60 py-16 sm:py-20"
      aria-label="Purity proof and quality promise"
    >
      <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
        <div className="flex flex-col gap-6 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <span className="inline-flex items-center gap-2 rounded-full border border-leaf/40 bg-card px-4 py-1.5 text-[0.66rem] font-bold uppercase tracking-[0.2em] text-leaf-dark">
              <Stamp className="h-3.5 w-3.5" aria-hidden="true" />
              The quality ledger
            </span>
            <h2 className="mt-4 font-display text-3xl font-semibold tracking-tight text-forest sm:text-4xl">
              Proof, not <em className="italic font-medium text-leaf-dark">promises.</em>
            </h2>
            <p className="mt-2 max-w-xl text-sm leading-relaxed text-muted-foreground sm:text-[0.95rem]">
              Anyone can print the word "pure" on a label. Here is what stands
              behind ours — and what happens the day it doesn't.
            </p>
          </div>
        </div>

        <motion.ul
          className="mt-10 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4"
          initial="initial"
          whileInView="animate"
          viewport={{ once: true, amount: 0.25 }}
          transition={{ staggerChildren: 0.1 }}
        >
          {CARDS.map((c) => (
            <motion.li
              key={c.title}
              variants={{ initial: { opacity: 0, y: 18 }, animate: { opacity: 1, y: 0 } }}
              transition={{ duration: 0.5, ease: [0.22, 1, 0.36, 1] }}
              className="group relative flex flex-col rounded-2xl border border-border bg-card p-5 shadow-[0_10px_26px_-18px_rgba(59,44,24,0.35)] transition-all duration-300 hover:-translate-y-1 hover:border-leaf/45 hover:shadow-[0_18px_38px_-18px_rgba(46,91,60,0.4)]"
            >
              {/* ledger stamp row */}
              <div className="flex items-center justify-between">
                <span className="flex h-11 w-11 items-center justify-center rounded-2xl border border-leaf/30 bg-leaf/10 text-leaf-dark transition-colors duration-300 group-hover:bg-leaf/15">
                  <c.icon className="h-5 w-5" aria-hidden="true" />
                </span>
                <span className="font-cinzel text-[0.54rem] font-bold uppercase tracking-[0.22em] text-gold-dark/70">
                  DNH · QA
                </span>
              </div>
              <h3 className="mt-4 font-display text-[1.02rem] font-semibold text-forest">
                {c.title}
              </h3>
              <p className="mt-1.5 flex-1 text-[0.8rem] leading-relaxed text-muted-foreground">
                {c.body}
              </p>
              <span className="mt-4 inline-flex items-center gap-1.5 border-t border-dashed border-border pt-3 text-[0.62rem] font-bold uppercase tracking-[0.16em] text-leaf-dark">
                <span
                  aria-hidden="true"
                  className="h-1.5 w-1.5 rounded-full bg-leaf-dark"
                />
                {c.meta}
              </span>
            </motion.li>
          ))}
        </motion.ul>

        {/* promise band */}
        <motion.div
          initial={{ opacity: 0, y: 16 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true }}
          transition={{ duration: 0.55, delay: 0.15 }}
          className="mt-8 flex flex-col items-center gap-4 rounded-2xl border border-leaf/25 bg-card px-6 py-6 text-center shadow-[0_14px_36px_-20px_rgba(46,91,60,0.35)] sm:flex-row sm:justify-between sm:text-left"
        >
          <p className="max-w-2xl text-[0.92rem] leading-relaxed text-forest">
            <span className="font-display font-semibold text-leaf-dark">
              Our standing promise:
            </span>{" "}
            if any Dhara bottle ever fails a purity test you run — send it
            back and the full amount returns to you. That is the whole policy.
          </p>
          <a
            href="#shop"
            className="btn-sheen inline-flex h-11 shrink-0 items-center gap-2 rounded-full bg-primary px-6 text-sm font-bold text-primary-foreground shadow-[0_10px_24px_-8px_rgba(46,91,60,0.5),inset_0_-2px_0_rgba(0,0,0,0.22)] transition-all hover:-translate-y-0.5 hover:bg-leaf-dark"
          >
            Shop with the promise
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </a>
        </motion.div>
      </div>
    </section>
  );
}
