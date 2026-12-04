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
| **Server mode — PRODUCTION** | **Vercel** (`bun run build`) → https://dharanatural.com | Full backend: Neon PostgreSQL, OTP accounts with real email, Razorpay Standard Checkout + webhooks, FEFO batch inventory, returns/refunds, 2FA admin, audit log, reports. No basePath. |
| **Server mode — dev** | `bun run dev` | Same code against a local/embedded Postgres; OTP shown in the dialog only while no mail provider is configured; simulated payment gateway drives the real state machine. |
| **Pages export** | `bun run build:pages` → GitHub Pages | The storefront + SEO as a static demo. Accounts stay in the visitor's browser; `/admin`, `/account` show explanatory notices. |

### Production sign-in bootstrapping (no seeded credentials)

Production **never** seeds staff accounts. The first Super Admin is created
with a one-time link:

```bash
DATABASE_URL=… bun run provision:admin     # prints /admin/setup?token=…
# open the link, set name + strong password → SUPER_ADMIN created
# recovery: rerun with --force, or --disable-2fa <email>
```

Staff can then enable TOTP two-factor from Settings. Buyer accounts verify
by OTP email (Resend) — the on-screen code is a development-only affordance.

### Dev-only seeded logins (ALLOW_DEMO_SEED=true, never in production)

| Role | Email | Password | Scope |
|---|---|---|---|
| Super Admin | `admin@dharanaturals.in` | `DharaAdmin@2026` | everything |
| Operations | `ops@dharanaturals.in` | `Ops@2026` | orders, products, inventory, coupons, support |
| Finance | `finance@dharanaturals.in` | `Fin@2026` | payments, refunds, reconciliation, reports |
| Support | `support@dharanaturals.in` | `Sup@2026` | orders, tickets, customer care |

**Buyer demo:** any seeded customer (e.g. `lakshmi@example.com` / `Customer@2026`).

## Tech stack

- **Next.js 16** (App Router) + **TypeScript**
- **Tailwind CSS 4** + **shadcn/ui** component library
- **Prisma ORM** with **PostgreSQL** (Neon serverless Postgres in production; embedded Postgres for local dev)
- **Zustand** for the shopping basket (persisted to localStorage)
- **zod** validated order API (`POST /api/orders`)
- **Resend** transactional email (OTP, order/payment/refund mail — template-configurable)
- **Razorpay** Standard Checkout + REST API (orders, webhooks, refunds, settlement sync)
- **Vercel Blob** for return/review photo uploads
- **Sonner** toast notifications, **next-themes** light/dark mode
- Brand fonts: Fraunces (display) + Inter (body)

## Getting started

```bash
# 1. Install dependencies
bun install        # or npm install

# 2. Start the embedded Postgres (no root needed; persistent db/pgdata)
#    — or point DATABASE_URL at any Postgres you already run
setsid nohup bun scripts/pg-dev-server.ts > pg.log 2>&1 &

# 3. Create the environment file (see .env.example for every variable)
cp .env.example .env   # then edit DATABASE_URL to the local Postgres

# 4. Migrate + seed (catalog, batches, templates, coupons — demo data
#    only with ALLOW_DEMO_SEED=true)
bun run db:deploy
ALLOW_DEMO_SEED=true bun scripts/seed.ts

# 5. Run the dev server
bun run dev         # http://localhost:3000

# 6. (optional) full API QA suite — 102 checks, writes download/qa-results.json
DATABASE_URL=… QA_WEBHOOK_SECRET=… bun scripts/qa-suite.ts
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

Every variable is documented with setup instructions in **[.env.example](.env.example)**.
Key production variables (all via Vercel → Settings → Environment Variables):

```
DATABASE_URL          Neon POOLED connection string (app)
DIRECT_DATABASE_URL   Neon direct connection (migrations)
SESSION_SECRET        32+ random chars — required, no fallback in production
CRON_SECRET           protects /api/cron/maintenance (scheduled in vercel.json)
RESEND_API_KEY        real email OTP / order mail
EMAIL_FROM             verified sender
RAZORPAY_KEY_ID/SECRET  start with TEST keys (rzp_test_…)
RAZORPAY_WEBHOOK_SECRET webhook signature (POST /api/webhooks/razorpay)
BLOB_READ_WRITE_TOKEN  photo uploads (connect a Vercel Blob store)
SITE_URL              https://dharanatural.com
```

Fail-fast validation runs at boot — a production deployment without the
required variables refuses to start with a precise error message.

## Deploying

### Production — Vercel + Neon + custom domain (primary)

1. Push this repo to GitHub; import it in Vercel (framework: Next.js —
   `bun run build` is picked up automatically; `postinstall` runs `prisma generate`).
2. Create a Neon project; run migrations once:
   `DATABASE_URL=<direct-url> bunx prisma migrate deploy`
3. Set the environment variables above (Production scope).
4. Seed the catalog (safe, no demo data): `DATABASE_URL=<pooled-url> APP_ENV=production bun scripts/seed.ts`
5. Bootstrap the Super Admin: `DATABASE_URL=<pooled-url> bun run provision:admin`
   → open `/admin/setup?token=…`, create your account, enable 2FA.
6. Add the custom domain `dharanatural.com` in Vercel → Domains and point DNS.
7. In the Razorpay dashboard add webhook `https://dharanatural.com/api/webhooks/razorpay`
   with the same secret; switch to live keys only after test-mode sign-off.

Full walkthrough: **download/Dhara-Naturals-Deployment-Readiness-Report.docx**.

### Static demo — GitHub Pages (secondary)

```bash
bun run deploy     # build:pages + push to gh-pages
# Live: https://deepmindq.github.io/Dhara/
```

## Product data

Pricing and sourcing follow the *Dhara Naturals material sheet*: groundnut (Anantapur), coconut (Tiptur — sulphur free), sunflower & safflower (Tiptur), sesame & jaggery & nuvupappu (Vijayawada), castor & mustard (Hyderabad), ghee (partner farms, bilona method), honey (Guntur), coconut powder.

---

© Dhara Naturals. Built with care.
