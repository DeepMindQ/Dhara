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
