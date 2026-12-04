# Dhara Naturals — Online Store

The official e-commerce storefront for **Dhara Naturals** — sun-dried, slow-pressed oils, bilona ghee, raw honey and farm staples sourced single-origin from the farms of Andhra Pradesh & Telangana, India.

![Dhara Naturals](public/logo.svg)

## About the brand

| | |
|---|---|
| **Theme** | Green organic — deep forest green, sage leaf and warm cream |
| **Catalog** | 13 products: 8 cold-pressed oils, 2 bilona ghees, honey, jaggery, coconut powder |
| **Pack pricing** | 1 L / 2 L / 5 L tiers (per-litre rates) for oils; 250 g / 500 g / 1 kg for jarred goods |
| **Features** | Product browser with category filters, pack-size selector, persistent basket, free shipping over ₹999, checkout with COD / UPI, **user accounts & order history, admin back office, full SEO layer** |

## Two faces of the app

| Mode | Where | What runs |
|---|---|---|
| **Server mode** | `bun run dev` (or any Node host) | Full backend: real accounts (scrypt + httpOnly cookie sessions), orders API, reviews, and the **admin panel** at `/admin` |
| **Pages export** | `bun run build:pages` → GitHub Pages | The storefront + complete SEO (meta, OG/Twitter, JSON-LD, sitemap, robots). No server, so accounts stay in the visitor's browser (demo-grade) and `/admin` shows a notice |

**Admin sign-in (seeded, dev default):** `admin@dharanaturals.in` / `DharaAdmin@2026` — change via `ADMIN_EMAIL` / `ADMIN_PASSWORD` before seeding for production.

## Tech stack

- **Next.js 16** (App Router) + **TypeScript**
- **Tailwind CSS 4** + **shadcn/ui** component library
- **Prisma ORM** with SQLite (`db/custom.db`)
- **Zustand** for the shopping basket (persisted to localStorage)
- **zod** validated order API (`POST /api/orders`)
- **Sonner** toast notifications, **next-themes** light/dark mode
- Brand fonts: Fraunces (display) + Inter (body)

## Getting started

```bash
# 1. Install dependencies
bun install        # or npm install

# 2. Create the environment file
echo 'DATABASE_URL=file:./db/custom.db' > .env

# 3. Push the Prisma schema and seed the catalog
bun run db:push
bun scripts/seed.ts

# 4. Run the dev server
bun run dev         # http://localhost:3000
```

## Project structure

```
prisma/schema.prisma        # User / Product / Order / OrderItem / Review models
src/lib/catalog.ts          # Catalog source of truth (from the material sheet)
src/lib/cart.ts             # Zustand basket store
src/lib/auth.ts             # Accounts store — server mode + static fallback
src/lib/server/auth.ts      # scrypt hashing, sessions, requireAdmin guard
src/app/api/auth/           # register / login / logout / me
src/app/api/orders/         # POST order (validated, server-computed totals)
src/app/api/reviews/        # Ratings & reviews (authed)
src/app/api/admin/          # Orders / products / reviews / stats (ADMIN only)
src/app/admin/page.tsx      # The back office UI (role-gated)
src/app/sitemap.ts          # sitemap.xml
src/app/robots.ts           # robots.txt
src/components/seo/         # JSON-LD structured data (Organization, WebSite,
                            #  Product catalog, FAQPage)
src/components/store/       # Header, hero, product cards, cart, checkout,
                            #  auth dialog, account drawer
public/products/           # Product imagery
public/brand/               # Hero & story imagery
scripts/seed.ts             # Database seeder (products, reviews, admin)
scripts/build-pages.sh      # Static export for GitHub Pages
scripts/deploy-gh-pages.sh  # One-command deploy to gh-pages branch
```

## Deploying

```bash
bun run deploy     # build:pages + push to gh-pages
# Live: https://deepmindq.github.io/Dhara/
```

To run the **backend version** (real logins + admin panel) on a public host,
deploy the server mode to any Node host (Render / Railway / Fly / VPS):
`bun install && bun run db:push && bun scripts/seed.ts && bun run build && bun run start` —
point the host's start command at `next start -p $PORT`.

## Product data

Pricing and sourcing follow the *Dhara Naturals material sheet*: groundnut (Anantapur), coconut (Tiptur — sulphur free), sunflower & safflower (Tiptur), sesame & jaggery & nuvupappu (Vijayawada), castor & mustard (Hyderabad), ghee (partner farms, bilona method), honey (Guntur), coconut powder.

---

© Dhara Naturals. Built with care.
