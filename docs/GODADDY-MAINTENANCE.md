# GoDaddy maintenance and integration acceptance

The existing Vercel schedule is not a GoDaddy scheduler. The opt-in GitHub Actions workflow is a proposed no-new-hosting mechanism, not an SLA. It runs only on main when repository variable DHARA_MAINTENANCE_ENABLED is true; leave the variable absent/false before merchant approval. GitHub scheduled runs may be delayed, disabled, or subject to account usage limits. A private GoDaddy preview cannot be reached by this external workflow.

1. Deploy and validate the consolidated private preview, including owner setup, commercial security and real database catalogue. Do not publish or enable live payments just to test scheduling.
2. Set PREVIEW_ORIGIN to the exact private preview origin; do not copy it to the published configuration. Disable diagnostic probe after successful runtime acceptance.
3. Test maintenance through an authorised runtime path. Check Store settings → Integration & maintenance readiness; no secret values are displayed.
4. After authorised publication and HTTPS acceptance, configure repository Actions secret DHARA_MAINTENANCE_SECRET to match hosting CRON_SECRET, then set repository variable DHARA_MAINTENANCE_ENABLED=true. The workflow calls only the canonical domain, refuses redirects, and logs no payload or credentials. Run manually once and confirm successful heartbeat and queues. Do not enable both Vercel and GitHub schedulers.
5. Verify Resend real delivery and retries, Razorpay test mode and signed webhooks, then separately approve live mode. SMS/DLT is a separate integration.
6. Review scheduler evidence and outbox failures daily. The 15-minute cadence balances email latency, payment reservation release and database compute usage. It is a starting assumption, not guaranteed latency or a verified free-tier fit. Measure actual Neon usage and hosting request duration. Stale maintenance is flagged after 45 minutes; the 20-minute recoverable lease prevents overlapping executions during ordinary operation. A process exceeding its lease needs investigation; individual operations retain their transactional protections.
7. For rollback disable the repository variable first; no schema migration is introduced by this change. Revert application release through the approved deployment process. Rotate/remove one-time migration secrets and never publish with owner setup enabled.

No actual provider credentials, scheduling activation or merchant database writes occur in CI. The owner panel describes configuration and observed heartbeat, not commercial acceptance.

## Domain and managed TLS acceptance (F15)

GoDaddy's Airo AI Builder documentation states that its custom-domain service normally issues SSL automatically using Google Trust: https://www.godaddy.com/en/help/dns-for-airo-ai-builder-42955 . Confirm that this applies to the actual hosting product before deciding whether a separately purchased certificate is required. Do not publish merely to test TLS.

A CSR is a certificate request, not an issued certificate. Keep any private key in an encrypted merchant-controlled location; never copy it to GitHub, application source, ChatGPT, the database, CI logs or general application environment variables. If the hosting product explicitly requires a custom certificate, use its authorised certificate installation controls and the matching issued certificate, key and intermediate chain. If the private key has been exposed, generate a new key and reissue/revoke the affected certificate with the issuer.

After the merchant authorises the production domain connection, verify hostname coverage, valid certificate chain, expiration/renewal, HTTP-to-HTTPS redirects, no mixed content, secure session cookies and correct canonical origin. Review DNS and CAA requirements with GoDaddy before changing records. TLS termination belongs at the hosting edge, not the Next.js application. Keep preview non-indexable; do not change SITE_URL or DNS without approved domain cutover. Record verification evidence without private keys. Razorpay activation remains outside F01–F18.
