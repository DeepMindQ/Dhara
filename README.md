# Dhara Naturals — Online Store

The official e-commerce storefront for **Dhara Naturals** — sun-dried, slow-pressed oils, bilona ghee, raw honey and farm staples sourced single-origin from the farms of Andhra Pradesh & Telangana, India.

![Dhara Naturals](public/logo.svg)

## About the brand

| | |
|---|---|
| **Theme** | Green organic — deep forest green, sage leaf and warm cream |
| **Catalog** | 13 products: 8 cold-pressed oils, 2 bilona ghees, honey, jaggery, coconut powder |
| **Pack pricing** | 1 L / 2 L / 5 L tiers (per-litre rates) for oils; 250 g / 500 g / 1 kg for jarred goods |
| **Features** | Full D2C commerce: catalog with variants/SKUs, stock-managed cart, coupons, COD/UPI/Razorpay checkout, OTP-verified accounts, buyer dashboard (orders, tracking, invoices, returns, refunds, wishlist, support tickets), 14-module admin back office with role-based permissions, audit trail and CSV reports |

## Two faces of the app

| Mode | Where | What runs |
|---|---|---|
| **Server mode** | `bun run dev` (or any Node host) | Full backend: OTP-verified accounts, orders with stock reservation, payments ledger, returns/refunds, RBAC-protected admin (14 modules), audit log, reports. **Logins below** |
| **Pages export** | `bun run build:pages` → GitHub Pages | The storefront + complete SEO. No server → accounts stay in the visitor's browser and `/admin`, `/account` show explanatory notices |

**Staff sign-ins (seeded dev defaults):**

| Role | Email | Password | Scope |
|---|---|---|---|
| Super Admin | `admin@dharanaturals.in` | `DharaAdmin@2026` | everything |
| Operations | `ops@dharanaturals.in` | `Ops@2026` | orders, products, inventory, coupons, support |
| Finance | `finance@dharanaturals.in` | `Fin@2026` | payments, refunds, reconciliation, reports |
| Support | `support@dharanaturals.in` | `Sup@2026` | orders, tickets, customer care |

**Buyer demo:** any seeded customer (e.g. `lakshmi@example.com` / `Customer@2026`).
New signups verify by OTP — with no email provider configured the code is shown in the dialog (dev mode).

Set `ADMIN_EMAIL` / `ADMIN_PASSWORD` before seeding for production, and always set `SESSION_SECRET`.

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


prisma/schema.prisma        # User/OtpCode/Address/Wishlist/Order/OrderItem/
                            #  Payment/ReturnRequest/Refund/Coupon/Notification/
                            #  SupportTicket/TicketMessage/AuditLog/Setting/
                            #  Product (SKU/MRP/stock/tax) / Review
src/lib/catalog.ts          # Catalog source of truth (from the material sheet)
src/lib/cart.ts             # Zustand basket store
src/lib/auth.ts             # Accounts store — server mode + static fallback
src/lib/server/auth.ts      # scrypt hashing, httpOnly cookie sessions
src/lib/server/roles.ts     # RBAC: 4 staff roles × 15 modules (view/manage)
src/lib/server/orders.ts    # lifecycle statuses, transitions, stock, coupons
src/lib/server/razorpay.ts  # order creation, HMAC verify, webhook signatures
src/lib/server/audit.ts     # audit trail (before/after snapshots)
src/lib/server/otp.ts       # OTP issue/verify (dev mode shows the code)
src/lib/server/settings.ts  # company/GSTIN/shipping/policies settings
src/app/api/auth/           # register (OTP), verify, login, logout, me
src/app/api/account/        # profile, addresses, wishlist, notifications
src/app/api/orders/         # checkout (stock+GST), list, cancel, invoice
src/app/api/returns/        # return/replacement requests + photo upload
src/app/api/payments/       # Razorpay create/verify/webhook
src/app/api/support/        # customer tickets
src/app/api/admin/          # 15 module routes, all role-guarded
src/app/account/page.tsx    # buyer dashboard (KPIs, tracker, actions)
src/app/admin/page.tsx      # admin shell (role-gated tabs)
src/components/admin/       # 14 admin modules (orders, products, inventory,
                            #  customers, returns, refunds, payments, coupons,
                            #  reviews, tickets, reports, staff, audit, settings)
src/app/sitemap.ts          # sitemap.xml
src/app/robots.ts           # robots.txt
src/components/seo/         # JSON-LD structured data
src/components/store/       # storefront: header, hero, cards, cart, checkout,
                            #  auth dialog (OTP), product dialog (wishlist)
public/products/           # Product imagery
public/brand/               # Hero & story imagery
scripts/seed.ts             # products+reviews+staff+customers+6 months of
                            #  orders/payments/returns/refunds/tickets/audit
scripts/build-pages.sh      # static export for GitHub Pages
scripts/deploy-gh-pages.sh  # one-command deploy to gh-pages branch
```

## Environment

```
DATABASE_URL=file:./db/custom.db
SESSION_SECRET=<random 32+ chars — required in production>
ADMIN_EMAIL=… ADMIN_PASSWORD=…      # seeded super admin
RAZORPAY_KEY_ID=… RAZORPAY_KEY_SECRET=…  # enables online payments
RAZORPAY_WEBHOOK_SECRET=…
NEXT_PUBLIC_RAZORPAY_KEY_ID=…        # bakes the online option into checkout
SMTP_PROVIDER=…                      # any value hides dev OTP display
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
