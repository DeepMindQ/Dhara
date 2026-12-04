# Post-merge engineering review

Baseline: a36aa29904285771ba6691cc3e263005c93f2522. Both development streams are ancestors of main; use the merged implementation, not a parallel rebuild. The agent's committed QA artifact reports 102/102; independent GitHub Actions run 47374332447 failed Prisma validation because DIRECT_DATABASE_URL was missing. This patch supplies the disposable CI direct URL, and closes the production maintenance endpoint when no secret is configured; production requests must use bearer auth. Neither patch is claimed tested until CI completes.

## Release blockers observed in source (not resolved by agent QA)
- GoDaddy remains the selected hosting target. Vercel-specific storage/cron and deployment instructions require portability review. No hosting or domain purchased.
- src/app/api/uploads/route.ts explicitly creates public blobs, while legacy PUT in src/app/api/returns/route.ts still writes local public files and only accepts local photo references. Replace with private persistent storage, authorized downloads and validated ownership; test production paths.
- src/app/api/payments/razorpay/route.ts PATCH treats callback HMAC alone as capture; check provider status, amount, currency and order association. Gateway order creation may overwrite existing gateway order IDs on retries.
- src/app/api/webhooks/razorpay/route.ts treats all insert errors as duplicate, and stored failed events cannot be retried via existing duplicate gate. Use provider event header, explicit unique conflict handling, processing state/retry/lease and reconciliation. Validate captured amount and currency.
- src/lib/server/payments.ts uses read-then-update capture/failed transitions; concurrent deliveries and abandonment sweep need race tests and conditional/locked transitions; late captures need explicit resolution. 
- src/app/api/admin/refunds/route.ts calls refund API before atomic claim; concurrent processing requests and ambiguous provider outcomes need idempotency and refundable balance protection.
- Return requests: duplicate line quantities, concurrent requests and rejection rollback require validation; avoid over-refunding or corrupting item quantities.
- Audit existing money fields (whole rupees), tax rounding, invoice policy, mandatory staff MFA, persistent sessions, job retries, demo content and real business data. Agent's 22 models are not equivalent to our 28-model proposal; integrate needed controls without unnecessary model proliferation.
- Independent QA must include clean migration, test and build, adversarial concurrency, failed webhook replay, amount mismatch, refund duplication and private attachment access. Local QA artifact is evidence, not live provider verification.

No commercial go-live until all release gates in PRODUCTION-MASTER-PLAN.md are met. Use no real secrets in repository or tests. Rotate PAT if exposed; never ask owner to paste it into chat.
