// Central environment configuration with fail-fast validation.
// SERVER-ONLY — never import this from a client component.
// Every variable name lives in .env.example with setup instructions.
import { z } from "zod";

const isProduction = process.env.NODE_ENV === "production";

const envSchema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  APP_ENV: z.enum(["development", "staging", "production"]).optional(),
  // Database — Neon PostgreSQL. DATABASE_URL = pooled connection (app),
  // DIRECT_DATABASE_URL = direct connection (migrations only).
  DATABASE_URL: z
    .string()
    .min(1, "DATABASE_URL is required — set the Neon connection string"),
  DIRECT_DATABASE_URL: z.string().optional(),
  // Security
  SESSION_SECRET: z.string().optional(),
  CRON_SECRET: z.string().optional(),
  // Email (Resend)
  RESEND_API_KEY: z.string().optional(),
  EMAIL_FROM: z.string().optional(),
  // Payments (Razorpay — use TEST keys first)
  RAZORPAY_MODE: z.enum(["off","test","live"]).default("off"),
  RAZORPAY_LIVE_APPROVED: z.string().optional(),
  RAZORPAY_KEY_ID: z.string().optional(),
  RAZORPAY_KEY_SECRET: z.string().optional(),
  RAZORPAY_WEBHOOK_SECRET: z.string().optional(),
  // Cloud storage (Vercel Blob)
  BLOB_READ_WRITE_TOKEN: z.string().optional(),
  // Site identity
  SITE_URL: z.string().url().optional(),
  // Opt-in flags
  ALLOW_DEMO_SEED: z.string().optional(),
  ALLOW_PAYMENT_SIMULATION: z.string().optional(),
});

const parsed = envSchema.safeParse(process.env);
if (!parsed.success) {
  const issues = parsed.error.issues
    .map((i) => `${i.path.join(".") || "env"}: ${i.message}`)
    .join("; ");
  throw new Error(`Invalid environment configuration — ${issues}. See .env.example.`);
}
const e = parsed.data;

const appEnv = e.APP_ENV ?? (isProduction ? "production" : "development");

// Session secret: required in production (no hardcoded fallback), stable
// dev fallback allowed outside production so local sessions survive restarts.
const sessionSecret =
  e.SESSION_SECRET ?? (isProduction ? undefined : "dhara-local-dev-secret-not-for-deployment");
if (!sessionSecret) {
  throw new Error(
    "SESSION_SECRET is required in production. Generate one with `openssl rand -base64 48` and set it in Vercel → Settings → Environment Variables."
  );
}
if (isProduction && sessionSecret.length < 32) {
  throw new Error("SESSION_SECRET must be at least 32 characters in production.");
}

export const env = {
  ...e,
  isProduction,
  appEnv,
  sessionSecret,
  siteUrl: (e.SITE_URL ?? (isProduction ? "https://dharanatural.com" : "http://localhost:3000")).replace(
    /\/$/,
    ""
  ),
  emailEnabled: Boolean(e.RESEND_API_KEY),
  emailFrom: e.EMAIL_FROM ?? "Dhara Naturals <onboarding@resend.dev>",
  razorpayEnabled: Boolean(e.RAZORPAY_KEY_SECRET && e.RAZORPAY_WEBHOOK_SECRET && (e.RAZORPAY_MODE === "test" && e.RAZORPAY_KEY_ID?.startsWith("rzp_test_") || e.RAZORPAY_MODE === "live" && e.RAZORPAY_LIVE_APPROVED === "true" && e.RAZORPAY_KEY_ID?.startsWith("rzp_live_"))),
  razorpayWebhookConfigured: Boolean(e.RAZORPAY_WEBHOOK_SECRET),
  blobEnabled: Boolean(e.BLOB_READ_WRITE_TOKEN),
  /** On-screen OTP display: development builds only AND only while no real
      mail provider is configured. Hard-off in production, always. */
  otpDevDisplay: !isProduction && !e.RESEND_API_KEY,
  /** Simulated payment gateway for local E2E when Razorpay keys are absent.
      Never available in a production build. */
  paymentSimulation:
    !isProduction && appEnv !== "production" && e.RAZORPAY_MODE === "off" && !e.RAZORPAY_KEY_ID && !e.RAZORPAY_KEY_SECRET && e.ALLOW_PAYMENT_SIMULATION !== "false",
  /** Demo/staging data seeding — explicit opt-in, never in the production app env. */
  demoSeed: e.ALLOW_DEMO_SEED === "true" && appEnv !== "production",
} as const;

export type Env = typeof env;
