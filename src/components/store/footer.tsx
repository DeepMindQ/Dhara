import {PREVIEW_STORE,whatsappLink,type PublicStore} from "@/lib/public-store";
import { OfficialLogo } from "./logo";
import {StoreHoursStatus} from "./store-hours-status";
import { asset } from "@/lib/asset";
import { Phone, Mail, MapPin, Clock, MessageCircle } from "lucide-react";
import Link from "next/link";

const NAV = [
  { href: "#shop", label: "Shop" },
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
            <OfficialLogo surface="dark" className="w-[216px]"/>
            <p className="mt-3 text-[0.78rem] font-semibold tracking-wide text-gold/80">
              <span className="font-telugu" lang="te">గానుగ నూనె</span> · Ganuga
              Nune — wood-pressed the old way
            </p>
            <p className="mt-3 max-w-xs text-[0.83rem] leading-relaxed text-cream/85">
              Explore wood-pressed oils, ghee, honey and farm staples. A Unit of Eaglefleet Exim.
            </p>
            <ul className="mt-6 flex flex-col gap-2 text-[0.78rem] text-cream/85">
              {info.phone&&<li className="flex items-center gap-2">
                <Phone className="h-3.5 w-3.5 shrink-0 text-gold" aria-hidden="true" />
                <a href={"tel:"+info.phone.replace(/[^+\d]/g,"")} className="hover:text-gold underline-offset-4 hover:underline">{info.phone}</a>
              </li>}
              {info.email&&<li className="flex items-center gap-2">
                <Mail className="h-3.5 w-3.5 shrink-0 text-gold" aria-hidden="true" />
                <a href={"mailto:"+info.email} className="break-all underline-offset-4 hover:underline">{info.email}</a>
              </li>}
              {info.whatsapp&&<li className="flex items-center gap-2"><MessageCircle className="h-3.5 w-3.5 shrink-0 text-gold" aria-hidden="true"/><a className="inline-flex min-h-11 items-center font-medium text-cream/85 underline-offset-4 hover:underline" href={whatsappLink(info.whatsapp)} target="_blank" rel="noopener noreferrer">Chat on WhatsApp</a></li>}
              {info.address&&<li className="flex items-start gap-2"><MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0 text-gold" aria-hidden="true"/><div><span className="font-semibold text-cream/85">Store address</span><address className="not-italic">{info.address}</address><a href={"https://www.google.com/maps/search/?api=1&query="+encodeURIComponent(info.address)} target="_blank" rel="noopener noreferrer" className="mt-1 inline-block font-medium text-cream underline underline-offset-4">Get directions</a></div></li>}
              {info.hours&&<li className="flex items-start gap-2"><Clock className="mt-0.5 h-3.5 w-3.5 shrink-0 text-gold" aria-hidden="true"/><div><span className="font-semibold text-cream/85">Store hours</span><p>{info.hours}</p><StoreHoursStatus hours={info.hours}/></div></li>}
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
                    className="inline-flex min-h-9 items-center text-sm font-medium text-cream/85 transition-colors hover:text-gold hover:underline hover:underline-offset-4"
                  >
                    {n.label}
                  </a>
                </li>
              ))}
              <li>
                <a
                  href={navigation?.some(n=>n.href.startsWith("/#"))?"/":"#top"}
                  className="text-[0.85rem] font-medium text-cream/75 transition-colors hover:text-gold hover:underline hover:underline-offset-4"
                >
                  Back to top
                </a>
              </li>
            </ul>
          </nav>

          <nav aria-label="Customer service"><h3 className="font-cinzel text-xs font-bold uppercase tracking-wider text-gold-light">Customer service</h3><ul className="mt-4 space-y-3 text-sm">{[["/account?tab=orders","Orders & tracking"],["/account?tab=support","Customer support"],["/policies/shipping","Shipping policy"],["/policies/returns","Returns policy"],["/policies/refund","Refund policy"]].filter(([href])=>process.env.NEXT_PUBLIC_BACKEND==="1"||!href.startsWith("/account")).map(([href,label])=><li key={href}><Link href={href} className="text-cream/85 underline-offset-4 hover:underline">{label}</Link></li>)}</ul><p className="mt-5 text-sm leading-relaxed text-cream/80">{info.deliveryNote}</p>{info.phone&&<a href={"tel:"+info.phone.replace(/[^+\d]/g,"")} className="mt-3 inline-flex min-h-11 items-center gap-2 rounded-lg border border-gold/40 px-3 text-sm font-semibold text-cream"><Phone className="h-4 w-4" aria-hidden="true"/>Call Dhara Naturals</a>}</nav>
        </div>

        {(info.gstin||info.fssai)&&<section aria-label="Business registration details" className="flex flex-wrap items-center justify-center gap-6 border-b border-gold/15 py-6"><div>{info.gstin&&<p className="text-sm text-cream/90"><span className="font-semibold">GSTIN:</span> <span className="font-mono">{info.gstin}</span></p>}</div>{info.fssai&&<div className="flex flex-wrap items-center justify-center gap-3"><img src={asset("/brand/fssai-mark.webp")} alt="FSSAI logo" width={90} height={45} className="h-[45px] w-[90px] rounded bg-white p-1 object-contain"/><div><p className="text-xs font-semibold text-cream/70">FSSAI Licence Number</p><p className="font-mono text-sm text-cream/95">{info.fssai}</p></div></div>}</section>}
        <div className="flex flex-col items-center justify-between gap-3 py-6 sm:flex-row">
          <p className="text-[0.74rem] text-cream/80">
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
                className="inline-flex min-h-9 items-center text-cream/90 underline-offset-4 transition-colors hover:text-gold hover:underline"
              >
                {label}
              </Link>
            ))}

          </nav>
        </div>
      </div>
      <div className="pb-[env(safe-area-inset-bottom)]" aria-hidden="true" />
    </footer>
  );
}
