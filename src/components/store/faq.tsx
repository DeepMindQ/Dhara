"use client";

import * as React from "react";
import { motion } from "framer-motion";
import { MessageCircle, ShieldCheck, Truck, BadgeCheck } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";

const WHATSAPP = "https://wa.me/919000000000?text=" +
  encodeURIComponent("Hi Dhara Naturals! I have a question about your oils.");

const FAQS = [
  {
    q: "How do I know your oils are genuinely wood-pressed?",
    a: "Because wood-pressed oil refuses to look refined. It keeps a dense, seed-true aroma, a deep natural colour, and sometimes a faint sediment at the bottom of the bottle — none of which survive factory refining. We press in small weekly runs on our wooden ganuga below 40°C, and we are happy to share the current pressing lot on WhatsApp before you order.",
  },
  {
    q: "Why did my coconut oil solidify in winter?",
    a: "It is supposed to. Pure coconut oil melts around 24°C, so it turns creamy or firm in cooler weather — that behaviour is a fingerprint of purity, not a defect. Place the bottle in warm water for a few minutes and it clears right up. Nothing is added to keep it artificially liquid.",
  },
  {
    q: "Do you deliver across India? Is Cash on Delivery available?",
    a: "Yes — we ship India-wide and orders reach most pin codes in 3–5 working days. Cash on Delivery is available, and delivery is free on orders above ₹999. You can also use code WELCOME50 for ₹50 off your first order.",
  },
  {
    q: "What if the oil or ghee doesn't taste right to me?",
    a: "Tell us and we will make it right — a fresh replacement or a full refund, your choice. We would rather lose a batch than a kitchen's trust. Every order carries our purity promise: not pure, fully refunded.",
  },
  {
    q: "Is your honey really raw and unprocessed?",
    a: "Our multi-floral honey is harvested from wild blossoms around Guntur and bottled without heating or blending. Slight crystallisation or a foam layer over time is natural behaviour for unprocessed honey — syrup that never changes is exactly what we avoid.",
  },
  {
    q: "Can I order in bulk for festivals, weddings or gifting?",
    a: "Absolutely — 5L packs are already discounted on site, and for larger festival or corporate orders we arrange special pricing and safe packaging. Message us on WhatsApp with your quantity and city and we will confirm the same day.",
  },
];

const ASSURANCES = [
  {
    icon: ShieldCheck,
    tint: "bg-sky-teal/10 text-sky-teal",
    title: "Purity promise",
    body: "Not pure? Fully refunded — no forms, no questions.",
  },
  {
    icon: Truck,
    tint: "bg-coral/10 text-coral",
    title: "Delivery & COD",
    body: "3–5 days, India-wide. Free above ₹999.",
  },
  {
    icon: MessageCircle,
    tint: "bg-gold/15 text-gold-dark",
    title: "Talk to a human",
    body: "WhatsApp us — a founder replies, not a bot.",
  },
];

export function Faq() {
  return (
    <section id="faq" className="scroll-mt-24 py-14 sm:py-20">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="grid gap-10 lg:grid-cols-[0.9fr_1.1fr] lg:gap-16">
          <motion.div
            initial={{ opacity: 0, x: -20 }}
            whileInView={{ opacity: 1, x: 0 }}
            viewport={{ once: true, amount: 0.3 }}
            transition={{ duration: 0.5 }}
          >
            <Badge className="gap-1.5 rounded-full border-gold/40 bg-gold/10 px-3 py-1 text-[0.66rem] font-bold uppercase tracking-[0.16em] text-gold-dark">
              Honest answers
            </Badge>
            <h2 className="mt-3 font-display text-3xl font-semibold leading-tight tracking-tight text-forest sm:text-4xl">
              Questions, answered{" "}
              <span className="italic text-gold-dark">honestly</span>
            </h2>
            <p className="mt-3 max-w-md text-[0.92rem] leading-relaxed text-muted-foreground">
              The things careful kitchens ask us before their first order —
              no marketing, just the truth about slow-pressed oils, ghee and
              honey.
            </p>

            <ul className="mt-8 flex flex-col gap-5">
              {ASSURANCES.map((a) => (
                <li key={a.title} className="flex items-center gap-4">
                  <span
                    className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl ${a.tint}`}
                  >
                    <a.icon className="h-5 w-5" aria-hidden="true" />
                  </span>
                  <span>
                    <span className="block text-[0.92rem] font-semibold text-forest">
                      {a.title}
                    </span>
                    <span className="mt-0.5 block text-[0.8rem] text-muted-foreground">
                      {a.body}
                    </span>
                  </span>
                </li>
              ))}
            </ul>

            <a
              href={WHATSAPP}
              target="_blank"
              rel="noopener noreferrer"
              className="mt-8 inline-flex items-center gap-2 rounded-full border border-leaf/40 bg-leaf/10 px-5 py-2.5 text-[0.85rem] font-bold text-leaf-dark transition-all hover:-translate-y-0.5 hover:border-leaf/60 hover:bg-leaf/15"
            >
              <MessageCircle className="h-4 w-4" aria-hidden="true" />
              Still deciding? Ask us on WhatsApp
            </a>
          </motion.div>

          <motion.div
            initial={{ opacity: 0, x: 20 }}
            whileInView={{ opacity: 1, x: 0 }}
            viewport={{ once: true, amount: 0.15 }}
            transition={{ duration: 0.5 }}
          >
            <Accordion
              type="single"
              collapsible
              className="w-full rounded-2xl border border-border/70 bg-card px-5 shadow-[0_2px_12px_-8px_rgba(74,45,23,0.25)] sm:px-7"
            >
              {FAQS.map((f, i) => (
                <AccordionItem
                  key={f.q}
                  value={`faq-${i}`}
                  className={i === FAQS.length - 1 ? "border-b-0" : ""}
                >
                  <AccordionTrigger className="py-5 text-left font-display text-[1rem] font-semibold leading-snug text-forest hover:no-underline hover:text-leaf-dark sm:text-[1.08rem]">
                    <span className="flex items-start gap-3">
                      <BadgeCheck
                        className="mt-1 h-4 w-4 shrink-0 text-gold"
                        aria-hidden="true"
                      />
                      {f.q}
                    </span>
                  </AccordionTrigger>
                  <AccordionContent className="pb-5 text-[0.87rem] leading-relaxed text-muted-foreground">
                    {f.a}
                  </AccordionContent>
                </AccordionItem>
              ))}
            </Accordion>
          </motion.div>
        </div>
      </div>
    </section>
  );
}
