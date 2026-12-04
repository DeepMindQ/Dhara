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
import { FAQS } from "@/lib/faq-data";

import {PREVIEW_STORE,whatsappLink,type PublicStore} from "@/lib/public-store";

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
    body: "Delivery options confirmed at checkout.",
  },
  {
    icon: MessageCircle,
    tint: "bg-gold/15 text-gold-dark",
    title: "Talk to a human",
    body: "Contact our customer support team.",
  },
];

export function Faq({info=PREVIEW_STORE}:{info?:PublicStore}) {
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
              {ASSURANCES.filter(a=>a.icon!==MessageCircle||Boolean(info.whatsapp)).map((a) => (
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

            {info.whatsapp&&<a
              href={whatsappLink(info.whatsapp)}
              target="_blank"
              rel="noopener noreferrer"
              className="mt-8 inline-flex items-center gap-2 rounded-full border border-leaf/40 bg-leaf/10 px-5 py-2.5 text-[0.85rem] font-bold text-leaf-dark transition-all hover:-translate-y-0.5 hover:border-leaf/60 hover:bg-leaf/15"
            >
              <MessageCircle className="h-4 w-4" aria-hidden="true" />
              Still deciding? Ask us on WhatsApp
            </a>}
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
