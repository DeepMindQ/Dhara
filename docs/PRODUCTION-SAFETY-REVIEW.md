# Production safety review — interim branch

This branch is based on main at 4d92af9b29bca55f783c64715dae275492c93541. The agent's reported PostgreSQL migration, atomic payments, FEFO, TOTP and tests were not present in the accessible branches when this patch was created. Do not replace the agent's newer work with this older baseline. Reconcile changes when that work is pushed.

## Included
- Require a configured production session secret; refuse unverified customer sessions.
- Issue sessions only after successful signup verification. Limit signup verification/resend to active, unverified customer accounts.
- Customer-only verified email password recovery; staff recovery must be handled by a secure admin process until the new TOTP/recovery system is integrated.
- Resend delivery via HTTPS, production fail-closed when missing, no production OTP echo, basic issuance throttling and one-time atomic OTP consumption.
- Explicit opt-in for demo seeding; prohibit demo seed in production.
- Environment variable template without credentials.

## Launch blockers (not fixed by this patch)
- Retrieve the agent's newer branch and run the complete build, typecheck, and test suite.
- Implement distributed OTP attempt/rate limiting, session revocation, staff 2FA/recovery, CSRF review and secret rotation.
- Verify actual email delivery and account recovery, including retry after initial email failure.
- Replace SQLite with tested durable PostgreSQL or MySQL; keep agent's atomic FEFO, stock and invoice changes.
- Configure real private object storage, scheduled jobs and backups on GoDaddy; verify persistence and restore.
- Use Razorpay POST webhooks, captured-payment checks, atomic idempotency, real refund API and settlement verification from newer code. Do not activate live keys on this baseline.
- Remove demo accounts, sample transactions, unverified reviews and stock indicators. Verify food information and policies.
- Test GoDaddy private preview and commercial capacity, then domain and HTTPS. No deployment or live payments authorised by this patch.
- Tests were not executed in the connected GitHub environment. This is a reviewable interim change, not a release.

## Local demo seed
Only on a disposable development database: ALLOW_DEMO_SEED=1 bun scripts/seed.ts
