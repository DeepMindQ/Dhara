# End-to-end functional QA and defect closure

Baseline: 7b644aa280f10a5aeb482ee5d0ba2025f74cbe5c. Hosted Preview only. Razorpay and production SSL/publication excluded; no merchant database edits or transactions without explicit authorisation. The CI database is disposable. Existing 304 storefront criteria, 37 admin workspaces, 8 customer workspaces and F01–F18 are authoritative scope, not automatic passes.

## Execution protocol
1. Record revision/fingerprint, environment, browser, role, fixture IDs, expected and actual result, timestamp and redacted evidence. Record PASS/FAIL/BLOCKED/NOT RUN separately from source presence.
2. Exercise positive, negative, boundary, permissions, repeat, reload, timeout/retry and concurrency where applicable. Use isolated fixtures for mutations, emails and load. Never exercise the merchant owner credentials without approval.
3. Triage P0 data loss/security/incorrect payment; P1 blocked purchase or incorrect financial/inventory outcome; P2 significant usability/operations; P3 cosmetic. For each failure reproduce, inspect shared server/API/UI logic, fix at source, add regression, run unit + browser + resilience CI, recheck hosted fingerprint and retest. Reopen on failure.
4. No functional freeze until zero open P0/P1, remaining issues explicitly accepted/deferred by owner, all required evidence recorded, and final CI green. No production publish.

## Journey test cases (expected results; execution not yet claimed)
| ID | Journey / steps | Expected result |
|---|---|---|
| QA-001 | Desktop home, refresh, inspect banner/logo/hero/links | Approved artwork and actual catalogue; no broken assets or overflow |
| QA-002 | Search exact, partial, typo, empty, invalid, keyboard and Escape | Relevant results, appropriate empty state, accessible selection/close |
| QA-003 | Categories, sort, filters, share URL, reload/back | Stable accurate catalogue and selection |
| QA-004 | Quick View open, select 1/2/5 L, zoom, close | Correct pack price and stock, focus restored |
| QA-005 | Full product page, pack deep link, invalid pack | Correct metadata/price; invalid pack 404 |
| QA-006 | Out-of-stock product, increment, buy now | No purchase of unavailable stock |
| QA-007 | Wishlist and compare as guest/customer; reload | Consistent state and ownership |
| QA-008 | Nationwide/restricted/suspended/empty delivery policy; 8 region PINs and invalid values | Shared public and order validation; no fake courier guarantee |
| QA-009 | Basket quantities, stale price, stock reduction | Accurate totals, confirmation before checkout |
| QA-010 | Published/disabled bundles and insufficient component stock | Correct component allocation and blocking |
| QA-011 | Coupon valid/expired/limit/stacking | Correct discount, rejection and redemption count |
| QA-012 | Shipping fee threshold boundary and COD disabled | Exact server-calculated total and permitted payment |
| QA-013 | Checkout missing/invalid address and PIN, retry after failure | No order or stock mutation for invalid input; fields preserved |
| QA-014 | Valid COD order, duplicate click/idempotent replay | One order and one stock allocation |
| QA-015 | Concurrent final-stock checkout | No oversell, expected conflicts, no 5xx |
| QA-016 | Customer signup, OTP, login, invalid/expired OTP, password reset | Valid account lifecycle, rate limit and no cross-account access |
| QA-017 | Customer overview, addresses, wishlist, profile, notifications | Persist valid data; reject invalid edits; private cache |
| QA-018 | Customer orders, tracking, repeat order | Correct ownership, courier reference and current stock/price |
| QA-019 | Customer cancellation before/after dispatch | State rules and exact stock/refund outcome |
| QA-020 | Return/replacement request, partial item return, duplicate action | Correct eligibility, evidence, quantities and financial effect |
| QA-021 | Support create/reply/close, attachment and review moderation | Private tickets, safe uploads, verified reviews |
| QA-022 | Owner/staff login, MFA, logout, invalid/expired session | Mandatory MFA, no unauthorized privileged access |
| QA-023 | Role matrix for every admin route; direct API and UI | Least privilege, proper 401/403, no unauthorised mutations |
| QA-024 | Catalogue create/edit/disable/delete, pack and gallery changes | Correct storefront/sitemap updates, historical orders preserved |
| QA-025 | Bulk price revision, approval, scheduled update, conflicting edit | Controlled transitions, audit and current price |
| QA-026 | Supplier/PO/receipt, batch expiry and FEFO, adjustments | Stock journal and physical count reconcile |
| QA-027 | Order pick/pack/dispatch, manual courier ID, delivered | Valid transitions, tracking visible to correct customer |
| QA-028 | COD collection, manual settlement, mismatch/reversal | Exactly one journal, accurate reconciliation |
| QA-029 | GST invoice/credit, partial refund, expense and profitability | Exact rupee/paise reconciliation and accountant review |
| QA-030 | Finance and business exports; period/filter, empty data | Workbook totals match displayed and underlying records |
| QA-031 | CRM/retention, promotions, campaigns and analytics consent | Actual attributable data, no fabricated metrics, no pre-consent tracking |
| QA-032 | Employee create/role change/deactivate, governance/audit | Immediate correct permissions and audit trail |
| QA-033 | Website content/banner draft and publication, store settings | Approved changes only; correct storefront reflection |
| QA-034 | Email outbox success/retry/failure and maintenance overlap | No duplicate sends, safe logs, valid lease ownership |
| QA-035 | Robots, canonical, sitemap, structured data, inactive product | Preview noindex, correct metadata, no stale links |
| QA-036 | Desktop/tablet/320px/mobile, light/dark, keyboard/zoom | No clipping, readable, usable controls, focus and contrast |
| QA-037 | Hosted homepage/product/account/admin performance | Record lab LCP/CLS/TBT and navigation; no field INP claim without evidence |
| QA-038 | Disposable backup/restore and rollback | Exact table digests, stock and ledger match |
| QA-039 | Deployment fingerprint and release approval | Correct runtime and approved CI revision; no publication |
| QA-040 | Provider/DB/network failure, interrupted checkout | Safe error state, retry, no duplicated transactions |

For each of the 37 administration workspaces and eight customer workspaces in F01-F18-APPLICATION-ACCEPTANCE.json: execute access/navigation, principal operation, negative/boundary, direct permission check, persistence/reload, responsive presentation and export/reconciliation where applicable. For storefront use every item in PREMIUM-304-ACCEPTANCE.json rather than substituting these journey summaries.

## Hosted defect register
| ID | Severity | Evidence | Status | Closure criterion |
|---|---|---|---|---|
| HA02-DEF-001 | P1 | 500039 rejected in Quick View; source requires approved prefixes; blank fails closed | Fix candidate, merchant enablement and CI/hosted retest pending | Explicit nationwide mode; restricted and suspended modes preserved; no invalid PIN accepted; shared checkout enforcement; COD checkout outside previous region; owner selects mode |
| HA02-DEF-002 | P3 | Desktop search shows two clear icons | Fix candidate: hide native WebKit clear control; regression pending | Single accessible clear action; preserve keyboard and mobile behavior |
| HA02-OBS-003 | Dependency | Groundnut Oil/Cow Ghee unavailable | Inventory evidence required | Reconcile actual eligible batches; never fabricate stock |
| HA03-OBS-004 | Dependency | Owner registration reached required MFA screen | Client enrolment pending | Owner independently signs in and authorises QA staff |
| HA01-OBS-005 | P2 | Preview origin initially rejected until runtime update | Retest after secret redeploy | Fresh session and same-origin operations pass; setup hash removed after provisioning |

## QA03 additional source findings and correction candidates
- QA-OBS-006: unpaid ready-for-dispatch cancellation was excluded in both customer UI and API; now uses shared permitted states and transactional cancellation; paid orders still require support. Browser regression verifies cancellation, stock restoration and duplicate rejection.
- QA-OBS-008: checkout now distinguishes PIN policy eligibility from real courier coverage; invalid leading-zero PIN rejected at form and order API.
- QA-OBS-009: shipping fee, threshold, COD, delivery areas, ETA and shelf-life use a single policy snapshot, checked under shared transaction lock; settings saves use exclusive lock. Checkout sends expected shipping and rejects changed charge before mutation. Regression covers stale charge rejection and valid order; deterministic live concurrent settings edit test remains outstanding.
- QA-OBS-007: older seven-day return helper remains under review; active return API uses configured window. No unverified return behavior changed.
All corrections require CI and hosted evidence. Merchant values are unchanged.

## QA04 return and refund integrity
- QA04-DEF-010: detail endpoint previously exposed canReturn for every delivered order. Shared policy now reconciles window, delivered timestamp, remaining quantities and active requests with purchase overview; mutation uses the same date rule.
- QA04-DEF-011: completed replacement quantities previously counted toward fully refunded-return order status. Only completed return allocations now qualify; malformed/legacy evidence cannot assert full return.
- QA04-DEF-012: returns/refunds list pagination could pass NaN or fractional inputs to Prisma. Invalid pagination now returns 400.
- QA04-DEF-013: manual completion reference rechecked under order lock, with blank reference rejected; repeat completion remains guarded.
- Added unit and isolated lifecycle regression with configured return window, replacement reservation and tracking, partial refund and duplicate rejection. No live payout. Physical returned-goods inspection, replacement repeat entitlement, statutory credit documents and merchant reconciliation still require separate acceptance.

## QA05 customer lifecycle correction candidates
- QA05-DEF-014: address creation and editing now reject leading-zero PINs consistently with checkout.
- QA05-DEF-015: registration handles concurrent unique-email conflicts as HTTP 409 rather than an unhandled database error. Live email and concurrent registration issuance require provider-enabled acceptance.
- QA05-DEF-016: successful customer verification/password recovery clears failed-login lockouts; guarded compare-and-set account update prevents stale recovery overwriting a changed account. OTP consumption still precedes account update; failure requires a fresh code.
- QA05-DEF-017: deletion requests preserve original timestamp on retries; initial request and cancellation audit evidence is atomic, duplicate cancellations are idempotent, marketing consent remains withdrawn and staff deletion requests are rejected.
- Added isolated OTP fixture lifecycle tests for expired, wrong and reused codes, verified login, locked-account reset, prior session revocation, address validation/ownership and deletion request retries. No actual email sent; delivery provider integration, complete data export/deletion fulfillment and UI acceptance remain open.

## QA06-A/B/D administration correction candidates
- QA06-DEF-018: executive dashboard now uses one repeatable-read snapshot for orders, payments, refunds, product stock, settings, reorder rules and recent orders; unknown reporting periods return HTTP 400. Existing KPI definitions and period/current scope preserved. Concurrency-specific dashboard snapshot stress testing remains outstanding.
- QA06-DEF-019: inactive catalogue products show zero sellable stock in administration list while physical batch quantities remain intact.
- QA06-DEF-020: batch creation rejects impossible calendar dates before JavaScript normalisation; date-only and explicitly zoned ISO datetime inputs supported. Existing dates are not altered.
- New isolated regression covers reporting periods and totals, invalid dates, valid receipt-free batch creation, duplicate batch rejection, product visibility and historical batch preservation.
- No merchant data modified. Actual product photo validation, procurement receiving dates, batch recall and physical inventory acceptance remain separate tasks.

## Retail scope correction — supplier and procurement exclusion
Owner confirmed separate online inventory, direct cost per pack, free delivery threshold, standard order receipt, COD and Razorpay. Supplier/procurement workflows excluded. Remove active supply-chain workspace and supplier entry controls; deny new supplier, procurement and supplier cash actions at API boundary; keep historical data and cost evidence. Stock allocation and financial collection/expense regression replace out-of-scope procurement journeys. No database migration or data deletion. Direct per-pack cost and historical cost snapshots remain a separate implementation requirement; no fake costs or supplier records. Historical cash records remain visible for accurate reconciliation. Existing acceptance register retains excluded workspace for traceability, not active navigation.

## Retail direct cost per product pack — candidate
Private pack cost configuration; no supplier dependency and no cost in public pack JSON. Authorized product changes atomically save cost configuration and audit history. New order costs snapshot configured cost; replacements use same precedence. Explicit clearing means unknown. Legacy receipt cost fallback only without a pack configuration; historical order costs unchanged. Inventory valuation reflects current pack costs, not historic order costs. Additive migration and isolated test required before release. No merchant data changed.

Cost-change audit entries record pack ID and configured/unconfigured state without numeric cost in the general staff-visible audit stream. The historical order snapshots retain actual numeric cost. Cost visibility and audit privacy remain subject to regression.
