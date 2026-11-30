import { Badge } from "@/components/ui/badge";
import { Sun, Droplets, HandHeart } from "lucide-react";

const practices = [
  {
    icon: Sun,
    title: "Sun-dried, always",
    body: "Seeds and copra rest on jute mats under open sun for days — no hot-air driers, no shortcuts. The sun decides the batch.",
  },
  {
    icon: Droplets,
    title: "Slow-pressed in small runs",
    body: "A wooden ghani turns gently below 40°C so the oils keep their aroma, colour and nutrients. Low yield, full character.",
  },
  {
    icon: HandHeart,
    title: "Fair to the farmer",
    body: "We buy directly from named farms and farmer families — Anantapur, Tiptur, Vijayawada, Guntur, Hyderabad — at fair prices.",
  },
];

export function Story() {
  return (
    <section id="story" className="scroll-mt-24 bg-forest py-16 text-cream sm:py-24">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="grid items-center gap-12 lg:grid-cols-2 lg:gap-20">
          <div className="relative order-2 lg:order-1">
            <div className="overflow-hidden rounded-[2rem] border border-cream/15 shadow-2xl">
              <img
                src="/brand/story.png"
                alt="Seeds and copra drying on woven jute mats under the sun in a rural courtyard"
                className="h-[300px] w-full object-cover sm:h-[400px]"
                loading="lazy"
              />
            </div>
            <div className="absolute -bottom-5 right-6 rounded-2xl bg-cream px-5 py-4 shadow-xl">
              <p className="font-display text-xl font-semibold text-forest">5</p>
              <p className="text-[0.66rem] font-semibold uppercase tracking-wider text-leaf-dark">
                source regions
              </p>
            </div>
          </div>

          <div className="order-1 lg:order-2">
            <Badge
              variant="outline"
              className="gap-1.5 rounded-full border-cream/25 bg-transparent px-3 py-1 text-[0.66rem] font-semibold uppercase tracking-[0.16em] text-cream/80"
            >
              Our story
            </Badge>
            <h2 className="mt-3 font-display text-3xl font-semibold leading-tight tracking-tight sm:text-4xl">
              <span className="italic text-secondary">Dhara</span> means flow —
              and we let everything flow slowly.
            </h2>
            <p className="mt-5 max-w-lg text-[0.95rem] leading-relaxed text-cream/80">
              Dhara Naturals began at a family kitchen table, frustrated that
              store-bought oils all tasted the same. We went back to what our
              grandmothers knew: seeds dried under the sun, pressed in small
              batches, ghee churned by hand the bilona way. No refining, no
              blending, no preservatives — just the harvest, honestly bottled.
            </p>

            <ul className="mt-8 flex flex-col gap-6">
              {practices.map((p) => (
                <li key={p.title} className="flex gap-4">
                  <span className="mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-cream/10">
                    <p.icon className="h-5 w-5 text-secondary" aria-hidden="true" />
                  </span>
                  <div>
                    <h3 className="text-[0.95rem] font-semibold">{p.title}</h3>
                    <p className="mt-1 max-w-md text-[0.83rem] leading-relaxed text-cream/70">
                      {p.body}
                    </p>
                  </div>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </div>
    </section>
  );
}
