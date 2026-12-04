/* eslint-disable @typescript-eslint/no-require-imports -- intentional CommonJS maintenance script */
// Dhara Naturals — Vercel Deployment Readiness Report (.docx)
// Cover: R1 recipe (design-system.md), FG-1 Forest Mint palette.
// Run: bun scripts/readiness-report.js
const {
  Document, Packer, Paragraph, TextRun, Table, TableRow, TableCell, TableLayoutType,
  WidthType, AlignmentType, HeadingLevel, BorderStyle, ShadingType, VerticalAlign,
  Header, Footer, PageNumber, PageBreak, SectionType, TableOfContents, ImageRun,
  NumberFormat,
} = require("docx");
const { imageSize } = require("image-size");
const fs = require("fs");

/* ───────────── palette (FG-1 Forest Mint — table colors darkened per design system) ───────────── */
const P = {
  bg: "0C1F1A", accent: "3DDBB5",
  cover: { titleColor: "FFFFFF", subtitleColor: "B0B8C0", metaColor: "90989F", footerColor: "687078" },
  primary: "16302A", body: "1C2A26", secondary: "5B6B66",
  table: { headerBg: "2A7A65", headerText: "FFFFFF", accentLine: "2A7A65", innerLine: "C5D8D0", surface: "EDF5F2" },
};

const NB = { style: BorderStyle.NONE, size: 0, color: "FFFFFF" };
const noBorders = { top: NB, bottom: NB, left: NB, right: NB };
const allNoBorders = { top: NB, bottom: NB, left: NB, right: NB, insideHorizontal: NB, insideVertical: NB };

/* ───────────── cover helpers (from design-system.md) ───────────── */
function splitTitleLines(title, charsPerLine) {
  if (charsPerLine <= 0) return [title];
  const lines = [];
  let rest = title;
  while (rest.length > charsPerLine) {
    let cut = -1;
    for (let i = Math.min(charsPerLine + 6, rest.length - 1); i >= Math.max(1, charsPerLine - 8); i--) {
      const ch = rest[i];
      if (ch === " " || ch === "-" || ch === "—" || ch === "·") { cut = i; break; }
    }
    if (cut === -1) cut = charsPerLine;
    lines.push(rest.slice(0, cut).trim());
    rest = rest.slice(cut).trim();
    if (lines.length >= 3) break;
  }
  if (rest) lines.push(rest);
  if (lines.length > 1 && lines[lines.length - 1].length <= 3) {
    const last = lines.pop();
    lines[lines.length - 1] += " " + last;
  }
  return lines;
}

function calcTitleLayout(title, maxWidthTwips, preferredPt = 40, minPt = 24) {
  const avgCharW = (pt) => pt * 11; // Latin average ~0.55em
  let titlePt = preferredPt, lines;
  while (titlePt >= minPt) {
    const cpl = Math.floor(maxWidthTwips / avgCharW(titlePt));
    if (cpl < 4) { titlePt -= 2; continue; }
    lines = splitTitleLines(title, cpl);
    if (lines.length <= 3) break;
    titlePt -= 2;
  }
  if (!lines) lines = [title];
  return { titlePt, titleLines: lines };
}

function calcCoverSpacing(o) {
  const usable = 16838 - (o.marginTop ?? 0) - (o.marginBottom ?? 0);
  const lineH = Math.ceil((o.titlePt || 32) * 23);
  const titleH = lineH * (o.titleLineCount || 1);
  const subH = o.hasSubtitle ? 420 : 0;
  const engH = o.hasEnglishLabel ? 420 : 0;
  const metaH = 340 * (o.metaLineCount || 0);
  const fixed = o.fixedHeight || 400;
  const content = titleH + subH + engH + metaH + fixed + 320;
  const remaining = Math.max(usable - content, 400);
  const FOOTER_MIN = 800;
  const rawTop = Math.floor(remaining * 0.45);
  const rawBottom = Math.floor(remaining * 0.45);
  const bottomSpacing = Math.max(rawBottom, FOOTER_MIN);
  const topSpacing = Math.max(rawTop - Math.max(0, FOOTER_MIN - rawBottom), 400);
  return { topSpacing, bottomSpacing };
}

function buildCoverR1(config) {
  const C = config.palette;
  const padL = 1200, padR = 800;
  const availableWidth = 11906 - padL - padR - 300;
  const { titlePt, titleLines } = calcTitleLayout(config.title, availableWidth, 40, 24);
  const titleSize = titlePt * 2;
  const spacing = calcCoverSpacing({
    titleLineCount: titleLines.length, titlePt,
    hasSubtitle: !!config.subtitle, hasEnglishLabel: !!config.englishLabel,
    metaLineCount: (config.metaLines || []).length, fixedHeight: 400,
  });
  const accentLeft = { style: BorderStyle.SINGLE, size: 8, color: C.accent, space: 12 };
  const children = [];
  children.push(new Paragraph({ spacing: { before: spacing.topSpacing } }));
  if (config.englishLabel) {
    children.push(new Paragraph({
      indent: { left: padL, right: padR }, spacing: { after: 500 },
      border: { bottom: { style: BorderStyle.SINGLE, size: 6, color: C.accent, space: 8 } },
      children: [new TextRun({ text: config.englishLabel.split("").join("  "), size: 18, color: C.accent, font: { ascii: "Calibri", eastAsia: "SimHei" }, characterSpacing: 40 })],
    }));
  }
  for (let i = 0; i < titleLines.length; i++) {
    children.push(new Paragraph({
      indent: { left: padL },
      spacing: { after: i < titleLines.length - 1 ? 100 : 300, line: Math.ceil(titlePt * 23), lineRule: "atLeast" },
      children: [new TextRun({ text: titleLines[i], size: titleSize, bold: true, color: C.cover.titleColor, font: { eastAsia: "SimHei", ascii: "Arial" } })],
    }));
  }
  if (config.subtitle) {
    children.push(new Paragraph({
      indent: { left: padL, right: padR }, spacing: { after: 800 },
      children: [new TextRun({ text: config.subtitle, size: 24, color: C.cover.subtitleColor, font: { eastAsia: "Microsoft YaHei", ascii: "Arial" } })],
    }));
  }
  for (const line of (config.metaLines || [])) {
    children.push(new Paragraph({
      indent: { left: padL + 200 }, spacing: { after: 80 },
      border: { left: accentLeft },
      children: [new TextRun({ text: line, size: 24, color: C.cover.metaColor, font: { eastAsia: "Microsoft YaHei", ascii: "Arial" } })],
    }));
  }
  children.push(new Paragraph({ spacing: { before: spacing.bottomSpacing } }));
  children.push(new Paragraph({
    indent: { left: padL, right: padR },
    border: { top: { style: BorderStyle.SINGLE, size: 2, color: C.accent, space: 8 } },
    spacing: { before: 200 },
    children: [
      new TextRun({ text: config.footerLeft || "", size: 16, color: C.cover.footerColor, font: { ascii: "Arial" } }),
      new TextRun({ text: "                                        " }),
      new TextRun({ text: config.footerRight || "", size: 16, color: C.cover.footerColor, font: { ascii: "Arial" } }),
    ],
  }));
  return [new Table({
    width: { size: 100, type: WidthType.PERCENTAGE },
    layout: TableLayoutType.FIXED,
    borders: allNoBorders,
    rows: [new TableRow({
      height: { value: 16838, rule: "exact" },
      children: [new TableCell({
        shading: { type: ShadingType.CLEAR, fill: C.bg }, borders: noBorders,
        verticalAlign: VerticalAlign.TOP,
        children,
      })],
    })],
  })];
}

/* ───────────── body helpers ───────────── */
function h1(text) {
  return new Paragraph({
    heading: HeadingLevel.HEADING_1,
    spacing: { before: 360, after: 160, line: 312 },
    keepNext: true,
    children: [new TextRun({ text, bold: true, size: 32, color: P.primary, font: { ascii: "Arial", eastAsia: "SimHei" } })],
  });
}
function h2(text) {
  return new Paragraph({
    heading: HeadingLevel.HEADING_2,
    spacing: { before: 280, after: 120, line: 312 },
    keepNext: true,
    children: [new TextRun({ text, bold: true, size: 28, color: P.primary, font: { ascii: "Arial", eastAsia: "SimHei" } })],
  });
}
function body(text, opts = {}) {
  return new Paragraph({
    alignment: AlignmentType.JUSTIFIED,
    spacing: { line: 312, after: 120 },
    children: [new TextRun({ text, size: 24, color: P.body, font: { ascii: "Times New Roman", eastAsia: "SimSun" }, ...opts })],
  });
}
function bodyRuns(runs) {
  return new Paragraph({
    alignment: AlignmentType.JUSTIFIED,
    spacing: { line: 312, after: 120 },
    children: runs.map((r) => new TextRun({ size: 24, color: P.body, font: { ascii: "Times New Roman", eastAsia: "SimSun" }, ...r })),
  });
}
function bullet(text, bold0) {
  const runs = [];
  if (bold0) runs.push(new TextRun({ text: bold0, bold: true, size: 24, color: P.body, font: { ascii: "Times New Roman", eastAsia: "SimSun" } }));
  runs.push(new TextRun({ text, size: 24, color: P.body, font: { ascii: "Times New Roman", eastAsia: "SimSun" } }));
  return new Paragraph({
    alignment: AlignmentType.LEFT,
    spacing: { line: 312, after: 80 },
    indent: { left: 360, hanging: 220 },
    children: [new TextRun({ text: "•  ", size: 24, color: P.table.accentLine, bold: true, font: { ascii: "Times New Roman" } }), ...runs],
  });
}
function caption(text) {
  return new Paragraph({
    alignment: AlignmentType.CENTER,
    spacing: { before: 80, after: 200, line: 280 },
    children: [new TextRun({ text, size: 21, color: P.secondary, italics: true, font: { ascii: "Times New Roman", eastAsia: "SimSun" } })],
  });
}

const CELL_MARGIN = { top: 80, bottom: 80, left: 140, right: 140 };
function th(text, widthPct) {
  return new TableCell({
    shading: { type: ShadingType.CLEAR, fill: P.table.headerBg },
    margins: CELL_MARGIN, verticalAlign: VerticalAlign.CENTER,
    width: widthPct ? { size: widthPct, type: WidthType.PERCENTAGE } : undefined,
    borders: { top: { style: BorderStyle.SINGLE, size: 4, color: P.table.accentLine }, bottom: { style: BorderStyle.SINGLE, size: 4, color: P.table.accentLine }, left: NB, right: NB },
    children: [new Paragraph({ spacing: { line: 276 }, children: [new TextRun({ text, bold: true, size: 21, color: P.table.headerText, font: { ascii: "Arial", eastAsia: "SimHei" } })] })],
  });
}
function td(text, opts = {}) {
  const lines = String(text).split("\n");
  return new TableCell({
    margins: CELL_MARGIN, verticalAlign: VerticalAlign.CENTER,
    width: opts.widthPct ? { size: opts.widthPct, type: WidthType.PERCENTAGE } : undefined,
    shading: opts.fill ? { type: ShadingType.CLEAR, fill: opts.fill } : undefined,
    borders: {
      top: NB,
      bottom: { style: BorderStyle.SINGLE, size: 2, color: P.table.innerLine },
      left: NB, right: NB,
    },
    children: lines.map((ln) => new Paragraph({
      spacing: { line: 276, before: 20, after: 20 },
      children: [new TextRun({ text: ln, size: opts.size ?? 21, bold: opts.bold, color: opts.color || P.body, font: { ascii: "Times New Roman", eastAsia: "SimSun" } })],
    })),
  });
}
function mkTable(headers, rows, widths) {
  return new Table({
    width: { size: 100, type: WidthType.PERCENTAGE },
    layout: TableLayoutType.FIXED,
    borders: {
      top: { style: BorderStyle.SINGLE, size: 6, color: P.table.accentLine },
      bottom: { style: BorderStyle.SINGLE, size: 6, color: P.table.accentLine },
      left: NB, right: NB,
      insideHorizontal: { style: BorderStyle.SINGLE, size: 2, color: P.table.innerLine },
      insideVertical: NB,
    },
    rows: [
      new TableRow({ tableHeader: true, cantSplit: true, children: headers.map((t, i) => th(t, widths?.[i])) }),
      ...rows.map((r, ri) => new TableRow({ cantSplit: true, children: r.map((cell, ci) => {
        const isObj = typeof cell === "object" && cell !== null && !(cell instanceof Paragraph);
        const v = isObj ? cell.text : cell;
        return td(v, { widthPct: widths?.[ci], ...(isObj ? cell : {}), fill: ri % 2 === 1 ? P.table.surface : undefined });
      }) })),
    ],
  });
}
function tableTitle(text) {
  return new Paragraph({
    keepNext: true, spacing: { before: 160, after: 80 },
    children: [new TextRun({ text, bold: true, size: 22, color: P.primary, font: { ascii: "Arial", eastAsia: "SimHei" } })],
  });
}

/* ───────────── content ───────────── */
const GO = { text: "Complete", color: "2A7A65", bold: true };
const PART = { text: "Ready with conditions", color: "8A6D1F", bold: true };

const bodyChildren = [];

/* 1 ─ Executive summary */
bodyChildren.push(h1("1  Executive Summary"));
bodyChildren.push(body(
  "This report certifies the production readiness of the Dhara Naturals e-commerce platform for commercial deployment on Vercel under the custom domain dharanatural.com. The work covers the eight requirement sections of the Vercel production-readiness milestone: database and deployment re-architecture, security and authentication hardening, the Razorpay payment integration, cloud object storage for customer photographs, food-specific commerce controls (batch tracking, expiry governance and recall support), configurable customer communications, production configuration, and a comprehensive quality-assurance pass."
));
bodyChildren.push(body(
  "The verdict: the application is ready for deployment to Vercel and for end-to-end verification with test-mode credentials. Every quality gate executed in this cycle passed: 102 of 102 API end-to-end checks, 17 of 17 automated unit and concurrency tests, a clean TypeScript production build, a working static-export build for the secondary GitHub Pages demo, browser-level buyer and administrator journeys, and a production-mode server smoke test that confirmed the security gates (no on-screen OTP, no dev endpoints, __Host- secure cookies, payment gateway disabled until keys are configured)."
));
bodyChildren.push(body(
  "Two constraints from the milestone brief remain enforced and are reflected in the go-live gate in Section 8: live payment keys are not enabled, and no demonstration data is seeded into the production database. Both are deliberate: live payments may only be switched on after the full Razorpay test-mode lifecycle has been signed off against the deployed site, and the production seed is limited to the real catalog, batch inventory, e-mail templates and policy settings."
));

/* 2 ─ Scope & method */
bodyChildren.push(h1("2  Scope, Environment and Verification Method"));
bodyChildren.push(body(
  "The verification ran on 4 December 2026 against the repository as pushed to github.com/DeepMindQ/Dhara branch main, commit 009823e (which merges the parallel M1/M2 infrastructure stream with this implementation). The application ran in server mode on Next.js 16.1.3 against an embedded PostgreSQL 19 cluster, exercising the same code path that Vercel will execute natively — no static export was involved in the backend verification."
));
bodyChildren.push(tableTitle("Table 1 — Verification environments"));
bodyChildren.push(mkTable(
  ["Environment", "Configuration", "Purpose"],
  [
    ["Development (server mode)", "next dev on port 3000, embedded PostgreSQL 19, OTP dev display on, simulated payment gateway", "Full API QA suite, browser E2E, RBAC and 2FA flows"],
    ["Production build (local)", "next build + next start, NODE_ENV=production, SESSION_SECRET set, no provider keys", "Build validation, production security gates, provisioning flow"],
    ["Static export", "build-pages.sh (PAGES_EXPORT=1, basePath /Dhara)", "Secondary GitHub Pages demo compatibility"],
    ["Unit / concurrency tests", "bun test against the same PostgreSQL", "Atomic primitives: invoice sequences, FEFO allocation, webhook idempotency"],
  ],
  [24, 44, 32]
));
bodyChildren.push(body(
  "The QA suite (scripts/qa-suite.ts, 102 checks) drives the real HTTP API surface end to end — registration and OTP verification, login brute-force lockout, password reset, guest and signed-in checkout, server-side pricing math, coupon rules, FEFO batch allocation, expiry and recall enforcement, simulated payment capture, signed webhook delivery and replay, returns-to-refunds processing, the four-role RBAC matrix, TOTP two-factor administration, a ten-way concurrent checkout race, cross-customer data isolation, upload validation and SEO surfaces. Results are written to download/qa-results.json; every check passed."
));

/* 3 ─ Readiness by requirement */
bodyChildren.push(h1("3  Readiness Assessment by Requirement Section"));
bodyChildren.push(tableTitle("Table 2 — Requirement coverage at a glance"));
bodyChildren.push(mkTable(
  ["Milestone section", "Status", "Primary evidence"],
  [
    ["1. Database & deployment (Neon PostgreSQL, native Vercel server)", GO, "PostgreSQL migration 20261204000000_init + 202612040002 (CHECK constraint); prisma migrate diff clean; server build green"],
    ["2. Security & auth (secrets, provisioning, OTP, 2FA, RBAC)", GO, "102-check suite sections A, E, G; production smoke: no dev OTP, __Host- cookie, 404 dev endpoints"],
    ["3. Razorpay integration (checkout, webhooks, refunds)", PART, "Suite section C: signature, idempotency, atomic capture/fail/retry, refunds. Live-key lifecycle pending test-mode sign-off"],
    ["4. Cloud storage for return/review photographs", PART, "Vercel Blob path implemented and validated in dev fallback; live store token to be connected at deploy time"],
    ["5. Food-specific commerce (batches, expiry, recalls)", GO, "Suite sections B, F, H: FEFO, min-shelf-life blocking, recall blast radius, DB CHECK constraint, no oversell under concurrency"],
    ["6. Customer communications (transactional e-mail)", PART, "11 configurable templates + delivery log implemented; real sending activates with the Resend key at deploy time"],
    ["7. Production configuration (domain, policies, tax, SEO)", GO, "Settings-driven policies, .env.example, sitemap/robots/canonical for dharanatural.com, cron in vercel.json"],
    ["8. Comprehensive QA", GO, "102/102 API checks, 17/17 unit tests, both builds, browser E2E, production smoke, persistence across restart"],
  ],
  [38, 14, 48]
));

bodyChildren.push(h2("3.1  Database and deployment"));
bodyChildren.push(body(
  "The data layer moved from SQLite to PostgreSQL: the Prisma schema declares the postgresql provider with a pooled connection string (DATABASE_URL) for the application and a direct connection (DIRECT_DATABASE_URL) for migrations, matching the Neon serverless model. A single checked-in baseline migration creates the full relational model — accounts, OTP codes, addresses, orders with per-batch item snapshots, the payment ledger, webhook events, refunds, returns, coupons, notifications, tickets, audit logs, e-mail templates and delivery logs, settings, and the atomic Counter table. A second migration adds a database-level CHECK constraint that batch quantities can never be negative. The GitHub Pages base path is now confined to the static-export build; the production build has no basePath and runs as a native Next.js server."
));
bodyChildren.push(h2("3.2  Security and authentication"));
bodyChildren.push(body(
  "No staff credentials exist in production: the first Super Admin is provisioned through a one-time, 24-hour, single-use link generated by scripts/provision-super-admin.ts (tested end to end, including replay rejection). Session secrets have no production fallback — the application refuses to boot without a 32-plus-character SESSION_SECRET. Sessions are HMAC-signed, carry a revocation epoch and an MFA claim, and are issued as __Host- prefixed Secure HttpOnly cookies in production. On-screen OTP display is compiled out of production builds and e-mail OTP fails fast if no provider is configured. Brute-force lockout (5 attempts, 15 minutes), OTP resend cooldowns and per-code attempt limits are all database-backed so they hold across serverless instances. Staff can enable RFC 6238 TOTP two-factor; pre-2FA sessions are rejected. The four admin roles are enforced by a module-by-module RBAC matrix verified for both grants and denials, and customer data is isolated per account."
));
bodyChildren.push(h2("3.3  Payments (Razorpay)"));
bodyChildren.push(body(
  "The checkout creates gateway orders through the Razorpay REST API and verifies the Standard Checkout callback with HMAC-SHA256. The webhook receiver is a POST endpoint at /api/webhooks/razorpay that verifies signatures over the raw body, records every event id as a primary key (duplicate deliveries are no-ops), and drives atomic state transitions for payment.captured, payment.failed, order.paid and refund.processed. Failure, abandonment (30-minute sweep via the Vercel cron job), retry and duplicate handling are all covered by tests. Refunds execute real full or partial refunds against the gateway for captured gateway payments and a manual UTR flow otherwise; fee, GST-on-fee and settlement fields are reconciled from the gateway. Until test keys are configured, online payment methods are refused at checkout with a clear message — verified in the production smoke test."
));
bodyChildren.push(h2("3.4  Cloud storage"));
bodyChildren.push(body(
  "Authenticated photograph uploads for returns, reviews and complaints run through a single validated endpoint: session required, a JPG/PNG/WebP whitelist, a 5 MB cap, and magic-byte verification so mislabelled files are rejected. In production the files land in Vercel Blob object storage under unguessable random path names (BLOB_READ_WRITE_TOKEN); the local-filesystem fallback used during development is compiled out of production."
));
bodyChildren.push(h2("3.5  Food-specific commerce"));
bodyChildren.push(body(
  "Stock now lives in SKU-level ProductBatch rows with manufacturing and best-before dates. Allocation is FEFO — first-expiry-first-out — with atomic conditional decrements so concurrent checkouts can never oversell; a configurable minimum remaining shelf life (default 14 days) blocks near-expiry stock, expired batches are never allocated, and the nightly cron marks past-date batches depleted. Every order item carries its batch code, enabling the recall workflow: marking a batch recalled instantly makes it unsellable, lists every affected order and customer, and triggers notification and recall e-mail templates. Product records carry ingredients, allergens, net quantity, HSN code and per-product FSSAI licence fields alongside the brand licence in settings."
));
bodyChildren.push(h2("3.6  Customer communications"));
bodyChildren.push(body(
  "Eleven transactional e-mail templates — OTP, password reset, order confirmation, payment confirmation, dispatch, delivery, cancellation, refund processed, return update, recall notice and account security — live in the database, are editable from the admin Settings module with variable placeholders, and are sent through Resend with a full delivery log. All buyer-facing state changes also create in-app notifications."
));
bodyChildren.push(h2("3.7  Production configuration"));
bodyChildren.push(body(
  "Company identity, GSTIN, CIN, FSSAI licence, support e-mail, phone, shipping thresholds, COD availability, delivery SLA, return window, minimum shelf life and the full text of the privacy, terms, shipping, cancellation and refund policies are admin-editable settings; the storefront policy pages render from them. .env.example documents every variable with setup instructions and no credentials. Canonical URLs, the sitemap and robots.txt switch to https://dharanatural.com via SITE_URL, and a ten-minute maintenance cron is declared in vercel.json."
));

/* 4 ─ Test results */
bodyChildren.push(h1("4  Test Execution and Results"));
bodyChildren.push(body(
  "All executed gates passed. The chart below shows the distribution of the 102 end-to-end API checks across the eleven QA modules; Table 3 summarises every gate."
));

// chart image
const chartPath = "/home/z/my-project/download/qa-coverage.png";
const dim = imageSize(fs.readFileSync(chartPath));
const imgW = 600;
const imgH = Math.round((dim.height / dim.width) * imgW);
bodyChildren.push(new Paragraph({
  alignment: AlignmentType.CENTER,
  spacing: { before: 120, after: 60 },
  children: [new ImageRun({ type: "png", data: fs.readFileSync(chartPath), transformation: { width: imgW, height: imgH } })],
}));
bodyChildren.push(caption("Figure 1 — API QA checks per module (102/102 passing, 4 December 2026)"));

bodyChildren.push(tableTitle("Table 3 — Quality gates"));
bodyChildren.push(mkTable(
  ["Gate", "Result", "Detail"],
  [
    ["API end-to-end suite (scripts/qa-suite.ts)", { text: "102 / 102 pass", color: "2A7A65", bold: true }, "Eleven modules: auth, pricing, payments, webhooks, refunds, RBAC, 2FA, concurrency, isolation, uploads, SEO"],
    ["Unit & concurrency tests (bun test)", { text: "17 / 17 pass", color: "2A7A65", bold: true }, "Password hashing, session tampering, HMAC signatures, lifecycle rules, RBAC matrix, OTP rules, production OTP leak check, 25-way invoice sequence race, 25-way FEFO allocation race, webhook idempotency, negative-quantity CHECK"],
    ["TypeScript production build", { text: "Clean", color: "2A7A65", bold: true }, "next build (Turbopack) with ignoreBuildErrors=false; 51 pages; prisma migrate diff reports no drift"],
    ["Static export build (GitHub Pages demo)", { text: "Clean", color: "2A7A65", bold: true }, "out/ with admin/account clean URLs, .nojekyll, sitemap and robots"],
    ["Browser end-to-end (Chromium)", { text: "Pass", color: "2A7A65", bold: true }, "Storefront, product dialog, basket, checkout, order placement (DHN-5ZCEQLX); admin login, 15 modules, inventory, settings; mobile viewport 390px; visual review of screenshots"],
    ["Production-mode smoke (next start)", { text: "Pass", color: "2A7A65", bold: true }, "No dev OTP in responses, dev endpoints 404, __Host- Secure cookie, admin login, payments gated without keys"],
    ["Super Admin provisioning flow", { text: "Pass", color: "2A7A65", bold: true }, "Token issue, strong-password policy, account creation, audit entry, single-use replay rejection"],
    ["Persistence across restart", { text: "Pass", color: "2A7A65", bold: true }, "Server restarted mid-suite: sessions remain valid, order counts identical (69 before/after)"],
  ],
  [30, 14, 56]
));

bodyChildren.push(h2("4.1  Concurrency and stock safety"));
bodyChildren.push(body(
  "Two independent races were executed. Through the HTTP API, ten concurrent checkouts targeted a batch holding five units: exactly five orders were created, five were refused with a retry signal, the batch finished at zero and five distinct order items were recorded. At the database level, twenty-five concurrent FEFO reservations against nineteen sellable units produced exactly nineteen successes; expired and recalled batches were never touched; a rolled-back reservation restored its units; and direct negative-quantity writes are now impossible thanks to the CHECK constraint. Invoice numbering under twenty-five concurrent transactions remained unique and gapless, and a rolled-back transaction did not consume a number."
));

/* 5 ─ Defects */
bodyChildren.push(h1("5  Defects Identified and Resolved"));
bodyChildren.push(body(
  "The QA pass surfaced real defects, all fixed in the pushed code. None remain open."
));
bodyChildren.push(tableTitle("Table 4 — Defects found and fixed during this cycle"));
bodyChildren.push(mkTable(
  ["#", "Defect", "Impact", "Fix"],
  [
    ["1", "FEFO allocator returned the raw product identifier (which may be a slug) while checkout matched resolved database ids — ordering by product slug crashed checkout with a 500", "Any client sending product slugs (including the race tests) could not check out", "inventory.ts now returns the resolved database id; re-verified by the concurrency suites"],
    ["2", "Pack type lacked the stock field the storefront reads for live badges; CheckoutPayload lacked the razorpay method", "TypeScript build failure (production build would fail on Vercel)", "Types extended; production build now clean"],
    ["3", "robots.ts and sitemap.ts used force-dynamic, incompatible with output:export — the GitHub Pages demo build failed", "Static demo could not be rebuilt", "Switched to hourly ISR revalidation; both build modes verified green"],
    ["4", "E-mail OTP in production without a mail provider silently stranded signups (code issued but never delivered)", "Sign-up dead-end on a misconfigured deployment", "issueOtp fails fast in production without RESEND_API_KEY with a clear error (adopted from the parallel safety review)"],
    ["5", "Runtime Postgres cluster directory and tool artifacts were committed to git, corrupting the cluster on fresh checkouts", "Broken local setup for any clone", "db/pgdata and tool-results untracked and ignored; build placeholder secret documented"],
  ],
  [5, 37, 24, 34]
));

/* 6 ─ Env checklist */
bodyChildren.push(h1("6  Environment Variable Checklist"));
bodyChildren.push(body(
  "The template .env.example in the repository root documents every variable with setup instructions. Set the Production scope in Vercel Settings, Environment Variables. Required-before-first-deploy values are marked MUST; the rest activate their integration when supplied."
));
bodyChildren.push(tableTitle("Table 5 — Production environment variables"));
bodyChildren.push(mkTable(
  ["Variable", "Required", "Where to obtain / notes"],
  [
    ["DATABASE_URL", { text: "MUST", bold: true, color: "8A1F1F" }, "Neon dashboard, POOLED connection string (host contains -pooler); add ?sslmode=require"],
    ["DIRECT_DATABASE_URL", { text: "MUST", bold: true, color: "8A1F1F" }, "Neon dashboard, direct (non-pooled) string — used by prisma migrate deploy only"],
    ["SESSION_SECRET", { text: "MUST", bold: true, color: "8A1F1F" }, "openssl rand -base64 48; 32+ chars; rotating it logs everyone out"],
    ["SITE_URL", { text: "MUST", bold: true, color: "8A1F1F" }, "https://dharanatural.com — drives canonical URLs, sitemap, robots, e-mail links"],
    ["APP_ENV", "MUST", "production — additionally blocks demo seeding and dev affordances"],
    ["CRON_SECRET", "Recommended", "openssl rand -hex 16; protects /api/cron/maintenance (scheduled every 10 minutes in vercel.json)"],
    ["RESEND_API_KEY", "Go-live", "resend.com API keys (re_...); enables real OTP, password recovery and transactional mail; production signups fail fast without it"],
    ["EMAIL_FROM", "Go-live", "Verified sender, e.g. Dhara Naturals <care@dharanatural.com>; onboarding@resend.dev until the domain is verified"],
    ["RAZORPAY_KEY_ID / RAZORPAY_KEY_SECRET", "Go-live", "Razorpay dashboard API keys — start with TEST keys (rzp_test_...); live keys only after test-mode sign-off"],
    ["RAZORPAY_WEBHOOK_SECRET", "Go-live", "Razorpay Settings, Webhooks; point at https://dharanatural.com/api/webhooks/razorpay with payment.captured, payment.failed, order.paid, refund.processed"],
    ["BLOB_READ_WRITE_TOKEN", "Recommended", "Create a Vercel Blob store and connect it to the project (token injected automatically); enables production photo uploads"],
  ],
  [26, 13, 61]
));
bodyChildren.push(body(
  "Two dev-only flags must never be set on Vercel: ALLOW_DEMO_SEED (seeds demonstration customers and orders; the seed script additionally refuses to run demo data when APP_ENV=production) and ALLOW_PAYMENT_SIMULATION (keeps the simulated gateway available in local runs; it is compiled out of production builds regardless)."
));

/* 7 ─ Deployment runbook */
bodyChildren.push(h1("7  Vercel Deployment — Step-by-Step"));
bodyChildren.push(body(
  "The steps below take roughly 30 to 45 minutes excluding DNS propagation. Every command assumes the repository root and the Vercel dashboard."
));

const steps = [
  ["Step 1 — Import the project into Vercel",
    "Push the repository to GitHub (done: main at 009823e). In Vercel choose Add New, Project, import DeepMindQ/Dhara. Vercel auto-detects Next.js; the build command bun run build runs prisma generate then next build, and postinstall already regenerates the Prisma client. Leave the install command as detected (bun). Do not set PAGES_EXPORT anywhere."],
  ["Step 2 — Create the Neon PostgreSQL database",
    "Create a project at neon.tech (region close to your Vercel region, e.g. Singapore or Mumbai). Copy two connection strings: the pooled one (host contains -pooler) and the direct one. Create separate Neon projects or branches for production and staging if you want isolated databases."],
  ["Step 3 — Apply the database migrations once",
    "Locally: DATABASE_URL=<direct-url> bunx prisma migrate deploy. This applies 20261204000000_init (the full relational model) and 202612040002 (batch quantity CHECK). Optionally verify with bunx prisma migrate diff --from-url <direct-url> --to-schema-datamodel prisma/schema.prisma — it must report no difference."],
  ["Step 4 — Set the environment variables",
    "In Vercel Settings, Environment Variables, add the Production values from Table 5: DATABASE_URL (pooled), DIRECT_DATABASE_URL, SESSION_SECRET, SITE_URL, APP_ENV=production, plus CRON_SECRET, Resend, Razorpay TEST keys and the webhook secret, and the Blob token when ready. Leave ALLOW_DEMO_SEED and ALLOW_PAYMENT_SIMULATION unset. Deploy once so the validation runs (the app refuses to boot with a precise error if anything required is missing)."],
  ["Step 5 — Seed the production catalog",
    "Locally: DATABASE_URL=<pooled-url> APP_ENV=production bun scripts/seed.ts. This seeds only real content: 13 products with SKU, MRP, GST and food-label fields, 35 inventory batches with manufacturing and best-before dates, 11 e-mail templates and the launch coupons. No customers, orders, payments, reviews or staff accounts are created."],
  ["Step 6 — Provision the first Super Admin",
    "Run DATABASE_URL=<pooled-url> bun run provision:admin. Open the printed one-time link (https://dharanatural.com/admin/setup?token=...) within 24 hours, create the account with a strong password, then enable TOTP two-factor from Settings. Recovery options: rerun with --force, or --disable-2fa <email>."],
  ["Step 7 — Connect the custom domain",
    "Vercel Settings, Domains, add dharanatural.com (and www). Point the domain DNS A record to 76.76.21.21 or the CNAME to cname.vercel-dns.com as instructed. Vercel issues the TLS certificate automatically. SITE_URL already matches."],
  ["Step 8 — Configure Razorpay (test mode first)",
    "In the Razorpay dashboard Settings, Webhooks, add https://dharanatural.com/api/webhooks/razorpay with the events payment.captured, payment.failed, order.paid and refund.processed, and the same secret as RAZORPAY_WEBHOOK_SECRET. Keep the TEST keys (rzp_test_) in Vercel and run the full buyer journey: sign up with a real inbox, place a Razorpay test order, confirm capture (order confirmed + invoice), attempt cancellation before dispatch, request a return after marking it delivered, and process the refund from the admin Refunds module. Verify each e-mail arrives."],
  ["Step 9 — Connect Vercel Blob and the cron",
    "Create a Blob store in Vercel Storage and attach it to the project (BLOB_READ_WRITE_TOKEN is injected). The maintenance cron is already declared in vercel.json (every 10 minutes): it sweeps abandoned unpaid orders, releases their stock, depletes past-best-before batches and expires stale OTP codes, authenticated by CRON_SECRET."],
];
for (const [t, d] of steps) {
  bodyChildren.push(new Paragraph({
    heading: HeadingLevel.HEADING_2,
    spacing: { before: 240, after: 100, line: 312 },
    keepNext: true,
    children: [new TextRun({ text: t, bold: true, size: 26, color: P.primary, font: { ascii: "Arial", eastAsia: "SimHei" } })],
  }));
  bodyChildren.push(body(d));
}

/* 8 ─ Go-live gate */
bodyChildren.push(h1("8  Go-Live Gate and Remaining Actions"));
bodyChildren.push(body(
  "The milestone brief is explicit: do not enable live payments or seed demonstration transactions into the production database until all critical defects are resolved. No critical defects remain open. The remaining actions are operational, not code:"
));
bodyChildren.push(tableTitle("Table 6 — Go-live gate"));
bodyChildren.push(mkTable(
  ["Gate", "Owner", "Blocking live launch?"],
  [
    ["Vercel production deployment boots with required env vars and serves the storefront, account and admin shells", "Deployer", "Yes"],
    ["Super Admin provisioned and 2FA enabled; demo data absent from the production database", "Deployer", "Yes"],
    ["Resend domain verified; OTP, password recovery and transactional e-mails delivered to a real inbox", "Owner", "Yes"],
    ["Razorpay TEST-mode full lifecycle signed off on the deployed domain (order, capture, webhook, cancellation, return, refund, reconciliation)", "Owner + finance", "Yes"],
    ["Razorpay LIVE keys swapped in and one live smoke purchase reconciled to the settlement report", "Owner", "Live payments only"],
    ["Vercel Blob connected; a return photograph uploaded and retrievable", "Deployer", "Recommended before launch"],
    ["Business settings filled in the admin Settings module (address, GSTIN, FSSAI licence, support contacts, policy wording)", "Owner", "Recommended before launch"],
    ["Staging environment (optional): a Vercel preview or separate Neon branch with APP_ENV=staging", "Deployer", "No"],
  ],
  [56, 16, 28]
));
bodyChildren.push(body(
  "After the live keys are swapped, verify one real low-value purchase end to end — checkout, capture webhook, invoice, dispatch through delivery, and settlement reconciliation in the admin Payments module — before announcing the store. The QA suite can be re-run against any deployment by setting QA_BASE to its URL with a matching QA_WEBHOOK_SECRET."
));

/* 9 ─ Appendix */
bodyChildren.push(h1("9  Appendix — Re-running the Verification"));
bodyChildren.push(body("All commands run from the repository root with dependencies installed (bun install)."));
bodyChildren.push(bullet("starts the disposable local PostgreSQL cluster on port 5433 (embedded-postgres, data in db/pgdata, never committed).", "bun scripts/pg-dev-server.ts"));
bodyChildren.push(bullet("applies migrations; ALLOW_DEMO_SEED=true additionally seeds the development demo dataset (never in production).", "bun run db:deploy && bun scripts/seed.ts"));
bodyChildren.push(bullet("runs the 17 unit and concurrency tests (tests/ — baseline.test.ts and database.test.ts).", "DATABASE_URL=... NODE_ENV=test bun test"));
bodyChildren.push(bullet("runs the 102-check end-to-end API suite (writes download/qa-results.json); QA_WEBHOOK_SECRET must match the server's RAZORPAY_WEBHOOK_SECRET.", "DATABASE_URL=... QA_WEBHOOK_SECRET=... bun scripts/qa-suite.ts"));
bodyChildren.push(bullet("full TypeScript validation; production build; static demo build.", "bun run typecheck; bun run build; bun run build:pages"));
bodyChildren.push(body(
  "The GitHub Actions workflow repeats the core gates on every push to main: install, schema validation, migrations, drift verification, typecheck, unit tests, lint baseline, production build and a boot smoke test."
));

/* ───────────── document assembly ───────────── */
const pageMargin = { top: 1440, bottom: 1440, left: 1701, right: 1417 };
const footer = (fmt) => new Footer({
  children: [new Paragraph({
    alignment: AlignmentType.CENTER,
    children: [new TextRun({ children: [PageNumber.CURRENT], size: 18, color: P.secondary, font: { ascii: "Times New Roman" } })],
  })],
});
const header = new Header({
  children: [new Paragraph({
    alignment: AlignmentType.RIGHT,
    border: { bottom: { style: BorderStyle.SINGLE, size: 2, color: P.table.innerLine, space: 4 } },
    spacing: { after: 60 },
    children: [new TextRun({ text: "Dhara Naturals — Vercel Deployment Readiness Report", size: 16, color: P.secondary, font: { ascii: "Arial" } })],
  })],
});

const doc = new Document({
  creator: "Dhara Naturals Engineering",
  title: "Dhara Naturals — Vercel Deployment Readiness Report",
  description: "Production readiness assessment, test evidence, environment checklist and deployment runbook",
  styles: {
    default: {
      document: {
        run: { font: { ascii: "Times New Roman", eastAsia: "SimSun" }, size: 24, color: P.body },
        paragraph: { spacing: { line: 312 } },
      },
    },
  },
  features: { updateFields: true },
  sections: [
    // cover
    {
      properties: { page: { size: { width: 11906, height: 16838 }, margin: { top: 0, bottom: 0, left: 0, right: 0 } } },
      children: buildCoverR1({
        title: "Vercel Production Deployment Readiness Report",
        subtitle: "Dhara Naturals — commercial deployment on Vercel with the custom domain dharanatural.com: readiness assessment, test evidence, environment checklist and go-live runbook",
        englishLabel: "DEPLOYMENT READINESS",
        metaLines: [
          "Store: Dhara Naturals — wood-pressed oils, bilona ghee, honey, jaggery",
          "Platform: Vercel + Neon PostgreSQL + Razorpay + Resend + Vercel Blob",
          "Repository: github.com/DeepMindQ/Dhara — main @ 009823e",
          "Quality gates: 102/102 API checks · 17/17 unit tests · builds clean",
          "Report date: 4 December 2026",
        ],
        footerLeft: "Dhara Naturals · Engineering",
        footerRight: "Confidential — internal use",
        palette: P,
      }),
    },
    // TOC (roman)
    {
      properties: {
        type: SectionType.NEXT_PAGE,
        page: { size: { width: 11906, height: 16838 }, margin: pageMargin, pageNumbers: { start: 1, formatType: NumberFormat.LOWER_ROMAN } },
      },
      footers: { default: footer("roman") },
      children: [
        new Paragraph({
          spacing: { before: 200, after: 200 },
          children: [new TextRun({ text: "Table of Contents", bold: true, size: 32, color: P.primary, font: { ascii: "Arial", eastAsia: "SimHei" } })],
        }),
        new TableOfContents("Table of Contents", { hyperlink: true, headingStyleRange: "1-1" }),
        new Paragraph({
          spacing: { before: 200 },
          children: [new TextRun({
            text: "Note: this Table of Contents is generated from field codes. After editing the document, right-click the table and choose Update Field to refresh the page numbers.",
            italics: true, size: 18, color: "888888",
          })],
        }),
        // No trailing PageBreak: the body section break already starts a new page.
      ],
    },
    // body (arabic from 1)
    {
      properties: {
        type: SectionType.NEXT_PAGE,
        page: { size: { width: 11906, height: 16838 }, margin: pageMargin, pageNumbers: { start: 1, formatType: NumberFormat.DECIMAL } },
      },
      headers: { default: header },
      footers: { default: footer("arabic") },
      children: bodyChildren,
    },
  ],
});

Packer.toBuffer(doc).then((buf) => {
  fs.writeFileSync("/home/z/my-project/download/Dhara-Naturals-Deployment-Readiness-Report.docx", buf);
  console.log("report written:", buf.length, "bytes");
});
