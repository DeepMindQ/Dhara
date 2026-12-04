# Dhara Naturals — GitHub Pages deploy bundle

`dhara-gh-pages-deploy.zip` (34 MB) is the complete static site, ready to
deploy. It includes the `.nojekyll` marker (fixes the GitHub Pages blank
page), all product/brand assets, the full SEO layer, and the static
`/admin` notice page.

## What was built this round (backend, logins & SEO)

- **SEO layer (ships in this bundle):** full metadata (title/description/
  keywords), Open Graph + Twitter cards, canonical URL, `sitemap.xml`,
  `robots.txt`, and 8 JSON-LD structured-data blocks — Organization,
  WebSite, Product catalog (all 13 products with prices/offers) and FAQ.
- **User accounts:** email/password sign-up & login with order history.
  On a server host these are real accounts (scrypt-hashed passwords,
  httpOnly cookie sessions, orders in the database). On GitHub Pages
  (no server) accounts live in the visitor's browser — demo-grade.
- **Admin back office (`/admin`):** role-gated dashboard with order
  pipeline (placed → packed → shipped → delivered), catalog editor,
  review moderation and KPI stats. Needs a server — on this static
  bundle `/admin` shows an explanatory notice.
- **Backend APIs:** auth (register/login/logout/me), orders, reviews and
  admin routes, all zod-validated and admin-guarded. Runs in server
  mode (`bun run dev` / `next start`) with Prisma + SQLite.

## Deploy

Option A — one command from the project root (needs a PAT with repo write
access, e.g. `github_pat_...`):

    GITHUB_TOKEN=<your PAT> bun run deploy

Option B — manual:

1. Unzip `dhara-gh-pages-deploy.zip` (contents at the archive root, incl.
   `.nojekyll` — use `unzip` so the dotfile is kept).
2. Push the folder contents to the `gh-pages` branch of
   `https://github.com/DeepMindQ/Dhara` (orphan commit, root of branch).
3. GitHub Pages serves it at https://deepmindq.github.io/Dhara/
   (first build takes ~1–2 minutes).

## Running the backend version (real logins + admin)

GitHub Pages can only serve static files. To go live with the full
backend, host the server mode on any Node host (Render / Railway /
Fly.io / VPS):

    bun install
    bun run db:push
    bun scripts/seed.ts        # creates admin@dharanaturals.in (change!)
    bun run build && bun run start

Default seeded admin sign-in: `admin@dharanaturals.in` / `DharaAdmin@2026`
— override with `ADMIN_EMAIL` / `ADMIN_PASSWORD` before seeding.

## This round: production baseline (Sections 1–6 & 8)

- **Buyer login & dashboard** (`/account` in server mode): OTP email
  verification, forgot/reset password, overview KPIs (total orders, in
  transit, delivered, wishlist, active returns, pending refund), order
  history with the 7-stage lifecycle tracker, cancellation with reason,
  return/replacement requests with photo upload, refunds view with credit
  notes, address book (CRUD + default), wishlist with move-to-cart,
  printable tax invoices, support tickets with threads, notification
  center, profile + password change + account deletion request.
- **Admin** (`/admin`): 14 role-gated modules — executive overview
  (10 KPIs, 6-month sales chart, action-required queue), order management
  (search/filter/paginate, lifecycle transitions, tracking + AWB, admin
  cancellation, invoices), products (variants with SKU/MRP/stock/tax,
  activate/hide), customers (purchase aggregates, block), returns
  (approve/reject/complete → auto refund), refunds (approve/process/
  complete with bank reference), payments + reconciliation (charges, GST
  on charges, net settlement, UTR), coupons (validity/usage/discounts),
  reviews moderation, support tickets (assign/reply/resolve), reports
  (13 types, date filters, sorting, CSV export), staff & roles
  (create accounts in the 4 roles), audit log (who/what/when with
  before/after), settings (company, GSTIN, FSSAI, shipping, policies).
- **RBAC (Section 5)**: SUPER_ADMIN / OPERATIONS / FINANCE / SUPPORT with
  module-level view/manage permissions enforced in every API route.
- **Order lifecycle (Section 3)**: payment_pending → placed → confirmed →
  processing → ready → shipped → out_for_delivery → delivered, plus
  payment_failed, cancelled, delivery_failed, returned_to_origin,
  partially_delivered, returned. Stock reserved at checkout, released on
  cancellation. GST-inclusive pricing with invoice numbering.
- **Razorpay (Section 4)**: server-side order creation, HMAC payment
  verification, webhook receiver with signature check, duplicate
  prevention. Activates with RAZORPAY_* keys; COD/UPI-on-delivery work
  today.
- **Seeded demo data**: 12 customers, 44 orders across all statuses,
  payments with settlements, returns/refunds, tickets, coupons, audit
  entries — every dashboard number comes from these transactions.

Deferred (needs credentials/infrastructure): real OTP email/SMS delivery
(SMTP_PROVIDER), live Razorpay keys, admin 2FA, courier API integration,
abandoned-cart tracking, and Section 7 (automotive marketplace — not
applicable to this single-brand store).
