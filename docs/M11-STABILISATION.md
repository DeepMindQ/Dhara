# M11 stabilisation gate (M12 explicitly excluded)
Do not publish, enable live payments or activate the production scheduler. M11 acceptance requires:
- Latest application CI, production browser acceptance and isolated commercial resilience workflow green.
- Real compiled app checkout contention at 10/25/50/100 simultaneous requests; expected stock exhaustion is HTTP 409, not a server failure. Report latency percentiles, status counts, conservation, unique invoices, ledger, audit and outbox evidence.
- Repeated checkout uses one idempotency key: one order only.
- Forced interruption of a disposable PostgreSQL transaction rolls back the stock decrement; database remains accessible.
- Disposable database dump/restore: compare order/payment/item/batch/audit/outbox/migration counts, stock total and schema. This is not proof of merchant backup or recovery.
- Host-specific GoDaddy and Neon WSS tests (read and write transactions, interrupted connection recovery, realistic load, memory/resource measurement) remain a separate controlled private acceptance exercise. Never load test merchant data or public endpoints without explicit scope and approval.
- 48–72-hour endurance evidence, merchant backup policy and restoration to a separate database, live provider acceptance, and human visual acceptance are outstanding until performed. Record actual measured evidence, not claimed SLA.
- No change to production flags, provider settings, domain, or merchant records during isolated CI. No additional subscriptions assumed. M12 must remain unopened.
