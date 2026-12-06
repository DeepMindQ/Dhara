# Dhara Naturals — Commercial Application

The Dhara Naturals D2C store, customer account and role-controlled administration application. The current release programme is **F01–F18: complete application finalisation and functional freeze**. Razorpay integration and public publication are outside this programme until separately approved.

## Application and hosting

| Component | Current arrangement |
|---|---|
| Repository | DeepMindQ/Dhara |
| Integrated release branch | rd16-consolidated-release (PR #25 into main) |
| Hosted application | GoDaddy Node.js 22 |
| Database | Neon PostgreSQL, Prisma migrations |
| Customer account | /account |
| Super Admin and employees | /admin |
| Private preview | GoDaddy Overview → Update Preview |
| Static GitHub Pages export | Browse-only; no commercial backend or account operations |
| Health and compiled identity | /api/health (status and build-input release fingerprint) |

A healthy GoDaddy status or successful GitHub import is not proof that the latest build is being served. Verify the compiled release fingerprint and actual functionality. The fingerprint is a digest of selected source/build inputs, not a Git commit SHA. Static export deliberately builds a different source configuration and is not comparable to the commercial server.

## Developer commands

Requires Node.js 22, Bun (as pinned by CI), and an isolated PostgreSQL database for testing.

```sh
bun install --frozen-lockfile
bun run db:generate
bun run db:deploy
bun run typecheck
bun run test
bun run lint --max-warnings=0
bun run build
npm start
node scripts/check-release-freeze.mjs
```

Use an isolated database and local test environment for development. Do not run seed scripts, migration commands, load tests or recovery rehearsals against the merchant database without explicit approval. The server binds to 0.0.0.0 and uses the hosting-assigned PORT. GoDaddy injects runtime secrets separately from compilation.

## Environment and security

Use .env.example for variable names and constraints, and the GoDaddy encrypted Secrets UI for credentials. Never include database connection URLs, session secrets, OTPs, email credentials or provider credentials in GitHub commits or support screenshots. Use a dedicated approved direct connection for migrations and a suitable runtime connection for the app. Production must not use demo accounts, demo seed data or simulated payment mode. Keep SEO indexing disabled on preview, and set PREVIEW_ORIGIN only to the exact authorised HTTPS preview origin.

The first owner uses the protected installation/bootstrap workflow. Thereafter the owner creates actual employees in Employees & access, applies role permissions and enforces staff authenticator security. The four roles are Super Admin, Operations, Finance and Support. No hardcoded production login is provided.

Private return, review and complaint attachments are access-controlled and stored in PostgreSQL with bounded upload quotas; this is not a Vercel Blob dependency. Monitor database storage and validate backup coverage.

## Day-to-day merchant operation

| Role | Typical workflow |
|---|---|
| Owner | /admin → Overview; review permissions, settings, financial reporting and release decisions |
| Operations | Product catalogue → Inventory & batches → Orders → Fulfilment & dispatch |
| Finance | Payments & collections → Finance Command Centre → GST documents → Refunds and reconciliations |
| Support | Customer 360 & CRM → Support tickets → Orders & tracking → Returns & replacements |
| Customer | /account → orders, tracking, addresses, wishlist, returns, support, profile and notifications |

For COD, confirm only real orders; allocate actual stock, complete packing verification, record the courier handover and AWB, update delivery status and reconcile manual collections. Never mark payment or delivery complete without evidence. Record actual return quantities and refund evidence. Use merchant-approved policies, real stock, lawful GST settings and authorised campaign rules. Keep financial reports reconciled with source transactions.

## Release and acceptance

1. All three GitHub workflows (Application CI, isolated commercial resilience, production browser acceptance) must pass on the candidate revision.
2. Verify GoDaddy is connected to the consolidated branch. Use Update Preview, not Publish to Live. Check Activities, runtime logs and /api/health, then perform the approved hosted acceptance exercises.
3. Use the application-wide acceptance register and its 304-point storefront sub-register. Record revision-specific evidence and owner decisions; passing CI alone is insufficient.
4. Verify actual inventory, delivery, email, maintenance, security, backup/recovery, analytics and hosting readiness. Indexing and public provider activation require approval.
5. Run `node scripts/check-release-freeze.mjs --freeze`. This is a documentation gate, not an automated deployment or security certification.
6. Record release-owner approval and a rollback baseline. Public domain activation and publication remain separately authorised.

## Release references

- [Application-wide F01–F18 acceptance register](docs/F01-F18-APPLICATION-ACCEPTANCE.json)
- [304-point storefront acceptance register](docs/PREMIUM-304-ACCEPTANCE.json)
- [M11 commercial stabilisation](docs/M11-STABILISATION.md)
- [GoDaddy maintenance and integration acceptance](docs/GODADDY-MAINTENANCE.md)
- [Application acceptance and operator runbook](docs/F01-F18-OPERATOR-RUNBOOK.md)

© Dhara Naturals.
