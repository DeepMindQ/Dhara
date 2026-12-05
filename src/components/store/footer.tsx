import {PREVIEW_STORE,whatsappLink,type PublicStore} from "@/lib/public-store";
import { Logo } from "./logo";
import { asset } from "@/lib/asset";
import { Sun, Droplets, Leaf, Phone, Mail, MapPin, Heart, Clock } from "lucide-react";
import Link from "next/link";

const assurances = [
  {
    icon: Sun,
    tint: "border border-gold/30 bg-gold/10 text-gold",
    title: "Sun-dried",
    body: "Every seed dries naturally under open sun — no machine driers.",
  },
  {
    icon: Droplets,
    tint: "border border-leaf/30 bg-leaf/10 text-leaf",
    title: "Ganuga-pressed",
    body: "Wooden ganuga below 40°C, keeping aroma and nutrients intact.",
  },
  {
    icon: Leaf,
    tint: "border border-sky-teal/30 bg-sky-teal/10 text-sky-teal",
    title: "Nothing added",
    body: "No preservatives, no blending, no refining — the harvest, bottled.",
  },
];

const NAV = [
  { href: "#shop", label: "Shop" },
  { href: "#reviews", label: "Reviews" },
  { href: "#story", label: "Our Story" },
  { href: "#faq", label: "FAQ" },
];

export function Footer({info=PREVIEW_STORE,navigation}:{info?:PublicStore;navigation?:{href:string;label:string}[]}) {
  return (
    <footer className="relative mt-auto bg-espresso-deep text-cream/80 wood-grain">
      <div
        className="absolute inset-x-0 top-0 h-1 bg-gradient-to-r from-transparent via-gold to-transparent"
        aria-hidden="true"
      />
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="grid gap-10 border-b border-gold/15 py-12 sm:grid-cols-2 lg:grid-cols-[1.3fr_1fr_1.2fr] lg:gap-16">
          <div>
            <Logo tagline />
            <p className="mt-3 text-[0.78rem] font-semibold tracking-wide text-gold/80">
              <span className="font-telugu" lang="te">గానుగ నూనె</span> · Ganuga
              Nune — wood-pressed the old way
            </p>
            <p className="mt-3 max-w-xs text-[0.83rem] leading-relaxed text-cream/60">
              Sun-dried, ganuga-pressed oils, bilona ghee and raw honey from
              the farms of Andhra Pradesh &amp; Telangana — delivered pure.
            </p>
            <ul className="mt-6 flex flex-col gap-2 text-[0.78rem] text-cream/60">
              {info.phone&&<li className="flex items-center gap-2">
                <Phone className="h-3.5 w-3.5 shrink-0 text-gold" aria-hidden="true" />
                <a href={"tel:"+info.phone.replace(/[^+\d]/g,"")} className="hover:text-gold underline-offset-4 hover:underline">{info.phone}</a>
              </li>}
              {info.email&&<li className="flex items-center gap-2">
                <Mail className="h-3.5 w-3.5 shrink-0 text-gold" aria-hidden="true" />
                <span className="select-all">{info.email}</span>
              </li>}
              {info.whatsapp&&<li><a className="font-medium text-cream/85 underline-offset-4 hover:underline" href={whatsappLink(info.whatsapp)} target="_blank" rel="noopener noreferrer">Chat on WhatsApp</a></li>}
              {info.address&&<li className="flex items-start gap-2"><MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0 text-gold" aria-hidden="true"/><div><span className="font-semibold text-cream/85">Store address</span><address className="not-italic">{info.address}</address></div></li>}
              {info.hours&&<li className="flex items-start gap-2"><Clock className="mt-0.5 h-3.5 w-3.5 shrink-0 text-gold" aria-hidden="true"/><div><span className="font-semibold text-cream/85">Store hours</span><p>{info.hours}</p></div></li>}
            </ul>
          </div>

          <nav aria-label="Footer">
            <h3 className="font-cinzel text-[0.7rem] font-bold uppercase tracking-[0.18em] text-gold/70">
              Explore
            </h3>
            <ul className="mt-4 flex flex-col gap-2.5">
              {(navigation??NAV.filter(n=>process.env.NEXT_PUBLIC_BACKEND!=="1"||n.href!=="#reviews")).map((n) => (
                <li key={n.href}>
                  <a
                    href={n.href}
                    className="text-[0.85rem] font-medium text-cream/75 transition-colors hover:text-gold hover:underline hover:underline-offset-4"
                  >
                    {n.label}
                  </a>
                </li>
              ))}
              <li>
                <a
                  href="#top"
                  className="text-[0.85rem] font-medium text-cream/75 transition-colors hover:text-gold hover:underline hover:underline-offset-4"
                >
                  Back to top
                </a>
              </li>
            </ul>
          </nav>

          <div>
            <h3 className="font-cinzel text-[0.7rem] font-bold uppercase tracking-[0.18em] text-gold/70">
              Our promise
            </h3>
            <ul className="mt-4 flex flex-col gap-4">
              {assurances.map((a) => (
                <li key={a.title} className="flex gap-3">
                  <span className={`mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${a.tint}`}>
                    <a.icon className="h-4 w-4" aria-hidden="true" />
                  </span>
                  <div>
                    <p className="text-[0.85rem] font-semibold text-cream/90">
                      {a.title}
                    </p>
                    <p className="mt-0.5 text-[0.74rem] leading-relaxed text-cream/55">
                      {a.body}
                    </p>
                  </div>
                </li>
              ))}
            </ul>
          </div>
        </div>

        {(info.gstin||info.fssai)&&<section aria-label="Business registration details" className="flex flex-wrap items-center justify-center gap-6 border-b border-gold/15 py-6"><div>{info.gstin&&<p className="text-sm text-cream/90"><span className="font-semibold">GSTIN:</span> <span className="font-mono">{info.gstin}</span></p>}</div>{info.fssai&&<div className="flex flex-wrap items-center justify-center gap-3"><img src={asset("/brand/fssai-mark.webp")} alt="FSSAI logo" width={90} height={45} className="h-[45px] w-[90px] rounded bg-white p-1 object-contain"/><div><p className="text-xs font-semibold text-cream/70">FSSAI Licence Number</p><p className="font-mono text-sm text-cream/95">{info.fssai}</p></div></div>}</section>}
        {/* engraved centre crest */}
        <div className="flex flex-col items-center gap-3 border-b border-gold/12 py-7">
          <img
            src={asset("/brand/emblem-eagle.png")}
            alt="The Dhara Naturals crest — an eagle with spread wings over a golden oil drop, ringed in laurels"
            className="h-16 w-auto opacity-90 drop-shadow-[0_6px_16px_rgba(217,161,59,0.25)]"
            loading="lazy"
          />
          <p className="font-cinzel text-[0.72rem] font-bold uppercase tracking-[0.4em] text-gold/75">
            A unit of Eaglefleet Exim
          </p>
        </div>

        <div className="flex flex-col items-center justify-between gap-3 py-6 sm:flex-row">
          <p className="text-[0.74rem] text-cream/50">
            © {new Date().getFullYear()} Dhara Naturals. Nourished by the sun.
          </p>
          <nav aria-label="Policies" className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[0.72rem]">
            {[
              ["/policies/privacy", "Privacy"],
              ["/policies/terms", "Terms"],
              ["/policies/shipping", "Shipping"],
              ["/policies/cancellation", "Cancellation"],
              ["/policies/refund", "Refunds"],
              ["/policies/returns", "Returns"],
            ].map(([href, label]) => (
              <Link
                key={href}
                href={href}
                className="text-cream/50 underline-offset-4 transition-colors hover:text-gold hover:underline"
              >
                {label}
              </Link>
            ))}
            <span className="flex items-center gap-1.5 text-[0.74rem] text-cream/50">
              {info.deliveryNote}
              <Heart className="h-3 w-3 text-coral" aria-hidden="true" />
            </span>
          </nav>
        </div>
      </div>
      <div className="pb-[env(safe-area-inset-bottom)]" aria-hidden="true" />
    </footer>
  );
}
