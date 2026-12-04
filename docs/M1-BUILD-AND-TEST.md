# M1 — Reproducible build and automated testing

Status: implementation committed; validation pending until CI evidence is retrieved. No deployment or live service activation. Baseline SQLite is temporary; PostgreSQL migration is M2. The earlier agent's work is still absent from accessible branches.

## Changes
- Node 22 LTS target (exact host-supported patch to be verified), Bun 1.3.4 and existing frozen lockfile.
- Typecheck/build fail on TypeScript errors; existing noImplicitAny exception and lint suppressions remain tracked technical debt.
- Explicit dev-only database mutation commands restricted to named disposable SQLite DBs. No accept-data-loss flag. Production migrate deploy will be added with reviewed M2 SQL.
- Query logging disabled to reduce accidental personal data leakage.
- CI workflow: install, generate/validate Prisma, isolated database creation, typecheck, nine baseline tests, advisory lint, production build and HTTP smoke. No provider credentials or deploy actions. Lint is advisory pending baseline remediation, not a release pass.
- Unit/integration tests cover existing auth, OTP one-time consumption, mock Razorpay signatures, lifecycle, simple tax math and role restrictions. They do not certify payment capture, refunds, concurrency, staff MFA, or full buyer/admin flows.
- Static GitHub Pages deployment is explicitly named deploy:demo; no automatic deploy in CI. Existing published demo is not a commercial application and must not collect real customer data.

## Local verification (disposable DB only)
Node 22 and Bun 1.3.4 required. On a clean checkout:
```sh
bun install --frozen-lockfile
export DATABASE_URL=file:./ci.db
export SESSION_SECRET=ci-only-not-a-production-secret-000000000000
bun run db:generate
bun run db:validate
NODE_ENV=test ALLOW_LOCAL_DB_MUTATION=1 bun run db:push
bun run typecheck
NODE_ENV=test bun run test
bun run lint
bun run build
bun run smoke
```
Never use production credentials in these commands. The build currently downloads Google fonts; if network fetch fails, vendor licensed font assets in a later patch. Report failures, not invented pass counts. GitHub Actions logs and exact commit SHA are required before accepting M1. 
