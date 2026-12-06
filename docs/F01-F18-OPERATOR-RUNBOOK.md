# Dhara Naturals — application acceptance and operator runbook

## Scope and restrictions

The F01–F18 programme covers the full non-Razorpay application. Preserve merchant data and existing approved commercial rules and branding. No public publication, live gateway activation, production scheduler activation, merchant database migration, destructive recovery test or load test without the appropriate explicit approval. Use isolated fixtures for stress and fault tests. No real customer personal information in test evidence or screenshots.

## Preview and release identity (F15)

1. Verify the candidate commit on rd16-consolidated-release and the three GitHub workflow conclusions. PR #25 is the integrated release review; don't assume that a historical green revision covers new changes.
2. GoDaddy → Dhara Naturals → Settings → Integrations: confirm the repository and branch. Overview → Update Preview. Do not disconnect or publish.
3. Confirm the matching imports in Activities, successful Node startup in Logs and database health. Open /api/health in the preview origin. Record status and the 24-hex-character release fingerprint alongside the GitHub revision.
4. Compare that identity with the same compiled server build's CI evidence. The fingerprint represents selected code, migrations, brand/product assets, dependencies and build configuration; not a Git SHA, not runtime configuration and not an authentication mechanism. An older server build may not expose it. Static Pages uses a different build identity.
5. Open the actual storefront, /admin and /account. Reload without cache if required. Confirm that the intended changes are visible.
6. For rollback identify an approved prior build, review schema compatibility and outstanding orders, obtain owner approval and restore that release using the supported deployment procedure. Never roll back production database schema/data blindly.

## Owner and employees (F02, F05, F06, F09)

- First owner: use the protected installation/bootstrap path; avoid shared credentials and disable one-time installation capability after setup.
- Employees & access: create named staff accounts, assign minimum role permissions, enrol authenticator, test session revocation and disable departed users. Keep recovery material offline.
- Product catalogue and categories: verify pack identifiers, price, tax, description, images, ingredients, allergens, storage and actual merchant-approved origin claims. Review imports and revisions before publication. Avoid artificial inventory or discounts.
- Inventory & batches and procurement: enter genuine opening quantities, costs, dates and supplier records. Reconcile physical stock and system stock. Test purchase order and goods receipt, duplicate submissions and reorder rules in a disposable acceptance dataset.
- Bundle management, promotions and coupons: validate component stock, applicable dates, eligibility, caps, conflicts and calculated values. Confirm automatic offers are actually eligible; do not advertise hypothetical savings.
- Orders and fulfilment: use the actual order list, review customer/delivery details, confirm, perform packing verification, generate parcel label, record carrier handover and tracking number, update status only on evidence. Manual tracking entry is supported; do not imply a live courier API.
- Payments & collections: record actual non-gateway collections and evidence. Finance validates cashbook, GST, refunds, costs, margins and invoice/credit documents; reconcile reports and exported Excel data to transaction-level records.
- Support, returns and reviews: associate tickets with the appropriate customer/order; validate allowed quantities, refund/return decisions and attachments; moderate genuine reviews without altering their substance.
- Website content: preview and approve content changes, publish or schedule only approved snapshots, verify published state and rollback on disposable fixtures. Review the scheduler dependency before relying on future changes.
- Executive reports: verify each period and filter, drilldowns, chart totals, exports and scheduled output against source records. Do not treat zero data as a system error without evidence.

## Customer journey (F01, F03, F04, F14)

1. Browse anonymously and validate mobile/desktop navigation, search, filter sharing, packs, comparison, wishlist, stock and pricing. Test unavailable products without forcing artificial stock.
2. Test real OTP registration and recovery only after the sender is configured. Verify own addresses, wishlist, notifications and profile.
3. For approved COD fixtures, check serviceability, basket price/stock, delivery and discounts, place once, confirm duplicate-submit protection and verify order details.
4. Staff completes packing, courier dispatch, tracking and delivery; customer verifies order status and invoice. Test cancellation where allowed, repeat purchases, partial return, replacement, refund history and support conversation.
5. Test unavailable serviceability, stale prices, expired promotions, rejected stock, network failure, user switching, privacy isolation, keyboard navigation and representative devices.

## SEO, analytics, email and scheduler (F07–F11)

- Preview must remain non-indexable. Review canonical domain, metadata, product structured data, sitemap, robots and merchant feed locally. After separately approved public publication, verify Search Console and Merchant Center, submit sitemap/feed and check rich results. No ranking guarantee.
- Validate consent accept/reject/withdraw, first-party visit attribution and order conversion, optional GA4 property and event evidence. Do not transmit raw search text, contact fields or payment data. Missing consent and blocked client events are not total-traffic measures.
- Configure a verified sender in the merchant account. Exercise OTP, reset, order notification, retry, terminal failure and report delivery. Check logs without displaying secrets.
- Follow GODADDY-MAINTENANCE.md. Approve one scheduler only. Verify authorised heartbeat, overlap protection, expired inventory and OTP/visit cleanup, due price changes, published snapshots, email retries and executive reports. Do not enable public endpoint access solely for preview testing.

## Host, performance and recovery (F12–F14)

Use approved isolated hosting/database resources for workload, failure and restore exercises. Record the actual release, environment, workload, resource use, errors, latency percentiles and recovery results. CI is useful but not proof of GoDaddy performance. Measure page performance on representative device/network profiles, distinguish field INP from lab proxies, inspect slow admin reports and data-heavy workflows, and evaluate accessibility with automated and manual checks. For merchant backups, use separate secured restore targets, compare row counts, stock, financial records, attachments and schema; obtain sign-off on recovery objectives and retention. Do not restore over the active database.

## Freeze decision (F17–F18)

Use F01-F18-APPLICATION-ACCEPTANCE.json and the original 304-point storefront register. Each accepted item records the exact compiled release, reviewer, date and evidence. Deferred items require explicit owner-approved reasons, with no unresolved release-critical defects. Re-run all applicable CI on the final candidate, close defects and verify the hosted revision. Execute the read-only command:

```sh
node scripts/check-release-freeze.mjs --freeze
```

This checks documented acceptance, not the authenticity of external evidence or legal/security certification. Do not claim completion when the command rejects the release. Record owner approval and rollback baseline. Public publication is a separate decision; Razorpay integration is excluded.

## Financial exception review and recovery evidence (F06/F13)

Use Management finance & cashbook → Reconciliation to distinguish missing settlement evidence, unmatched amounts, duplicate journal records and matched records. Review both journal shortfalls and journal excess; they must not be netted together. A single recorded bank settlement must reconcile to exactly one active matching cash journal entry. A zero amount difference alone is not independent proof of a bank deposit. Verify against the actual bank statement and retain supporting evidence; reverse erroneous journal entries using the audited workflow rather than editing transaction history. Export the full reconciliation workbook and review the current all-time exceptions separately from period cash movements. Accountant acceptance remains required.

The isolated resilience workflow checks the restored schema, aggregate counts and stock conservation, and compares row counts and deterministic content digests for every public database table. Only disposable CI fixture digests are published. This does not establish the completeness of an actual merchant backup, verify physical inventory or certify recovery time. Merchant recovery exercise: obtain owner-approved backup retention and recovery objectives; record the source snapshot time and app revision; restore into a separate restricted Neon database; compare authorised record counts and financial/stock totals, sample invoices and private attachments using authorised test accounts, verify schema compatibility, record measured restore duration and data-loss window, and destroy the temporary restore environment only after sign-off. Never direct a restore or a load test at the active merchant database. Do not publish customer records or merchant backup digests in CI artifacts.
