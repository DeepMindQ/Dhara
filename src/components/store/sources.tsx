import { Badge } from "@/components/ui/badge";
import { MapPin } from "lucide-react";

const sources = [
  {
    place: "Anantapur — Khadiri & Lepakshi",
    what: "Groundnuts",
    note: "Red-soil groundnuts, sun-dried on jute mats",
  },
  {
    place: "Tiptur",
    what: "Coconut, sunflower, safflower",
    note: "Copra & kurudi mix — sulphur free",
  },
  {
    place: "Vijayawada",
    what: "Sesame, nuvupappu, jaggery",
    note: "White & black sesame, chemical-free jaggery",
  },
  {
    place: "Hyderabad",
    what: "Castor, black mustard",
    note: "Household staples, pure pressed",
  },
  {
    place: "Guntur",
    what: "Multi-floral honey",
    note: "Raw, unpasteurised, single apiary",
  },
  {
    place: "Partner farms",
    what: "Bilona ghee",
    note: "Hand-churned from cultured butter",
  },
];

export function Sources() {
  return (
    <section id="sources" className="scroll-mt-24 py-14 sm:py-20">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <Badge
              variant="outline"
              className="gap-1.5 rounded-full border-leaf/40 bg-secondary px-3 py-1 text-[0.66rem] font-semibold uppercase tracking-[0.16em] text-leaf-dark"
            >
              Traceability
            </Badge>
            <h2 className="mt-3 font-display text-3xl font-semibold tracking-tight text-forest sm:text-4xl">
              Know where every drop comes from
            </h2>
            <p className="mt-2 max-w-xl text-sm leading-relaxed text-muted-foreground sm:text-[0.95rem]">
              Each product page carries its farm and method. This is the map —
              no anonymous supply chains.
            </p>
          </div>
        </div>

        <div className="mt-9 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {sources.map((s) => (
            <article
              key={s.place}
              className="group relative overflow-hidden rounded-2xl border border-border/70 bg-card p-5 transition-all hover:-translate-y-0.5 hover:shadow-md"
            >
              <div
                className="absolute inset-x-0 top-0 h-1 bg-gradient-to-r from-leaf-dark via-leaf to-secondary"
                aria-hidden="true"
              />
              <p className="flex items-center gap-1.5 text-[0.7rem] font-bold uppercase tracking-wider text-leaf-dark">
                <MapPin className="h-3.5 w-3.5" aria-hidden="true" />
                {s.place}
              </p>
              <h3 className="mt-2.5 font-display text-lg font-semibold text-forest">
                {s.what}
              </h3>
              <p className="mt-1 text-[0.82rem] leading-relaxed text-muted-foreground">
                {s.note}
              </p>
            </article>
          ))}
        </div>
      </div>
    </section>
  );
}
