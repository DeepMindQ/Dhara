import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Leaf, Sun, Droplets, Truck } from "lucide-react";

const stats = [
  { icon: Sun, value: "13", label: "Single-origin products" },
  { icon: Leaf, value: "0", label: "Preservatives & additives" },
  { icon: Droplets, value: "8", label: "Slow-pressed oils" },
];

export function Hero() {
  return (
    <section id="top" className="relative overflow-hidden">
      <div className="mx-auto max-w-7xl px-4 pt-10 pb-6 sm:px-6 sm:pt-16 lg:px-8 lg:pt-24">
        <div className="grid items-center gap-10 lg:grid-cols-[1.05fr_1fr] lg:gap-16">
          <div className="flex flex-col items-start">
            <Badge
              variant="outline"
              className="mb-5 gap-1.5 rounded-full border-leaf/40 bg-secondary px-3.5 py-1.5 text-[0.7rem] font-semibold uppercase tracking-[0.14em] text-leaf-dark"
            >
              <Sun className="h-3.5 w-3.5" aria-hidden="true" />
              Sun-dried · Small-batch · Since the family farm
            </Badge>

            <h1 className="font-display text-4xl font-semibold leading-[1.08] tracking-tight text-forest sm:text-5xl lg:text-[3.4rem]">
              Oils pressed the way
              <span className="relative mx-2 inline-block">
                <span className="relative z-10 italic text-leaf-dark">time</span>
                <svg
                  viewBox="0 0 120 12"
                  className="absolute -bottom-1 left-0 h-2.5 w-full"
                  aria-hidden="true"
                >
                  <path
                    d="M3 8 C 35 2, 80 2, 117 6"
                    fill="none"
                    stroke="#cde3c2"
                    strokeWidth="5"
                    strokeLinecap="round"
                  />
                </svg>
              </span>
              intended.
            </h1>

            <p className="mt-6 max-w-xl text-base leading-relaxed text-muted-foreground sm:text-lg">
              From the red soils of Anantapur to the coconut groves of Tiptur —
              seeds dried under the sun, pressed slow in small batches, and
              bottled with nothing added. Ghee churned the bilona way, honey
              raw from the wild blossoms of Guntur.
            </p>

            <div className="mt-8 flex flex-wrap items-center gap-3">
              <Button
                asChild
                size="lg"
                className="h-12 rounded-full bg-leaf-dark px-7 text-[0.95rem] font-semibold text-primary-foreground shadow-[0_10px_30px_-10px_rgba(46,90,60,0.5)] transition-all hover:-translate-y-0.5 hover:bg-leaf-dark/90 hover:shadow-[0_14px_34px_-10px_rgba(46,90,60,0.55)]"
              >
                <a href="#shop">
                  Shop the harvest
                  <Leaf className="ml-1 h-4 w-4" aria-hidden="true" />
                </a>
              </Button>
              <Button
                asChild
                variant="outline"
                size="lg"
                className="h-12 rounded-full border-forest/25 bg-card px-7 text-[0.95rem] font-semibold text-forest hover:bg-secondary"
              >
                <a href="#story">Meet the farmers</a>
              </Button>
            </div>

            <dl className="mt-10 grid w-full grid-cols-3 gap-4 border-t border-border/70 pt-7">
              {stats.map((s) => (
                <div key={s.label} className="flex flex-col gap-1">
                  <s.icon className="h-4 w-4 text-leaf" aria-hidden="true" />
                  <dd className="font-display text-2xl font-semibold text-forest sm:text-3xl">
                    {s.value}
                  </dd>
                  <dt className="text-[0.72rem] font-medium uppercase tracking-wide text-muted-foreground sm:text-xs">
                    {s.label}
                  </dt>
                </div>
              ))}
            </dl>
          </div>

          <div className="relative">
            <div
              className="absolute -inset-6 -z-10 rounded-[3rem] bg-[radial-gradient(closest-side,var(--color-secondary),transparent)]"
              aria-hidden="true"
            />
            <div className="relative overflow-hidden rounded-[2.2rem] border border-border/60 shadow-[0_30px_60px_-30px_rgba(26,46,34,0.35)]">
              <img
                src="/brand/hero.png"
                alt="Rustic table with bottles of cold-pressed oils, seeds in wooden bowls and fresh leaves in morning light"
                className="h-[300px] w-full object-cover sm:h-[420px] lg:h-[480px]"
                loading="eager"
              />
              <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-forest/45 via-forest/10 to-transparent p-5 pt-16">
                <p className="flex items-center gap-2 text-[0.8rem] font-medium text-cream/95">
                  <Truck className="h-4 w-4 shrink-0" aria-hidden="true" />
                  Free delivery on orders above ₹999
                </p>
              </div>
            </div>
            <div className="absolute -left-3 top-6 hidden rotate-[-4deg] rounded-2xl border border-border/60 bg-card px-4 py-3 shadow-lg sm:block lg:-left-8">
              <p className="font-display text-sm font-semibold text-forest">
                Groundnut, Anantapur
              </p>
              <p className="text-[0.68rem] font-medium uppercase tracking-wider text-leaf-dark">
                ₹400 / litre · solar dried
              </p>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
