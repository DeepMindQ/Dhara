# Dhara Naturals — Online Store

The official e-commerce storefront for **Dhara Naturals** — sun-dried, slow-pressed oils, bilona ghee, raw honey and farm staples sourced single-origin from the farms of Andhra Pradesh & Telangana, India.

![Dhara Naturals](public/logo.svg)

## About the brand

| | |
|---|---|
| **Theme** | Green organic — deep forest green, sage leaf and warm cream |
| **Catalog** | 13 products: 8 cold-pressed oils, 2 bilona ghees, honey, jaggery, coconut powder |
| **Pack pricing** | 1 L / 2 L / 5 L tiers (per-litre rates) for oils; 250 g / 500 g / 1 kg for jarred goods |
| **Features** | Product browser with category filters, pack-size selector, persistent basket, free shipping over ₹999, checkout with COD / UPI, order tracking via API |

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
prisma/schema.prisma        # Product / Order / OrderItem models
src/lib/catalog.ts          # Catalog source of truth (from the material sheet)
src/lib/cart.ts             # Zustand basket store
src/app/api/products/       # GET products
src/app/api/orders/         # POST order (validated, server-computed totals)
src/components/store/       # Header, hero, product cards, cart drawer, checkout
public/products/           # Product imagery
public/brand/               # Hero & story imagery
scripts/seed.ts             # Database seeder
scripts/gen-serial.sh       # Product image generation helper
```

## Product data

Pricing and sourcing follow the *Dhara Naturals material sheet*: groundnut (Anantapur), coconut (Tiptur — sulphur free), sunflower & safflower (Tiptur), sesame & jaggery & nuvupappu (Vijayawada), castor & mustard (Hyderabad), ghee (partner farms, bilona method), honey (Guntur), coconut powder.

---

© Dhara Naturals. Built with care.
