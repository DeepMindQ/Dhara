import { notFound } from "next/navigation";
import { connection } from "next/server";
import Link from "next/link";
import type { Metadata } from "next";
import {publicUrl,seoRobots} from "@/lib/seo";
import { DEFAULT_SETTINGS, getSettings } from "@/lib/server/settings";
import {Footer} from "@/components/store/footer";
import {WhatsAppFab} from "@/components/store/whatsapp-fab";
import {PREVIEW_STORE,publicStore} from "@/lib/public-store";

export const revalidate = 300;

const POLICIES = [
  { slug: "privacy", key: "privacy", title: "Privacy Policy" },
  { slug: "terms", key: "terms", title: "Terms & Conditions" },
  { slug: "shipping", key: "shipping", title: "Shipping Policy" },
  { slug: "cancellation", key: "cancellation", title: "Cancellation Policy" },
  { slug: "refund", key: "refund", title: "Refund Policy" },
  { slug: "returns", key: "returns", title: "Returns & Replacements" },
] as const;

export function generateStaticParams() {
  return POLICIES.map((p) => ({ slug: p.slug }));
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const meta = POLICIES.find((p) => p.slug === slug);
  if (!meta) notFound();
  const description = `${meta.title} for Dhara Naturals online store.`;
  const url = publicUrl(`/policies/${meta.slug}`);
  return {title:meta.title, description, alternates:{canonical:url}, robots:seoRobots(), openGraph:{title:meta.title+" | Dhara Naturals",description,url},twitter:{card:"summary",title:meta.title,description}};
}

export default async function PolicyPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const meta = POLICIES.find((p) => p.slug === slug);
  if (!meta) notFound();

  const preview = process.env.PAGES_EXPORT === "1";
  // Commercial policy content is editable in administration and must be
  // resolved only at request time, not from a database during compilation.
  if (!preview) await connection();
  const settings = preview ? DEFAULT_SETTINGS : await getSettings();
  const body =
    (settings.policies as Record<string, string>)[meta.key] ??
    "This policy is being updated. Please contact support for details.";

  const info=preview?PREVIEW_STORE:publicStore(settings);
  return (
    <><main className="min-h-screen bg-cream text-forest">
      <div className="mx-auto max-w-2xl px-4 py-10 sm:px-6">
        <Link
          href="/"
          className="inline-flex items-center gap-2 rounded-full border border-border bg-card px-4 py-1.5 text-[0.72rem] font-bold uppercase tracking-[0.14em] text-forest hover:bg-cream-dark"
        >
          ← Back to the store
        </Link>
        <h1 className="mt-6 text-2xl font-bold tracking-tight text-forest sm:text-3xl">
          {meta.title}
        </h1>
        <p className="mt-1 text-[0.72rem] font-medium uppercase tracking-[0.16em] text-muted-foreground">
          Dhara Naturals · Last updated {new Date().toLocaleDateString("en-IN", { day: "numeric", month: "long", year: "numeric" })}
        </p>
        <div className="mt-6 rounded-2xl border border-border bg-card p-5 text-[0.85rem] leading-relaxed text-foreground/90 sm:p-7">
          {preview && <p className="mb-4 font-semibold">Draft policy for development preview only. Not approved for commercial use.</p>}
          {body.split(/\n+/).map((para, i) => (
            <p key={i} className="mb-3 last:mb-0">
              {para}
            </p>
          ))}
        </div>
        <nav className="mt-6 flex flex-wrap gap-2" aria-label="Other policies">
          {POLICIES.filter((p) => p.slug !== slug).map((p) => (
            <Link
              key={p.slug}
              href={`/policies/${p.slug}`}
              className="rounded-full border border-border bg-card px-3.5 py-1.5 text-[0.72rem] font-semibold text-forest hover:border-gold/40 hover:bg-cream-dark"
            >
              {p.title}
            </Link>
          ))}
        </nav>
        <p className="mt-6 text-[0.72rem] leading-relaxed text-muted-foreground">
          Questions? Write to{" "}
          <a className="font-semibold text-forest underline underline-offset-2" href={`mailto:${settings.supportEmail}`}>
            {settings.supportEmail}
          </a>
        </p>
      </div>
    </main><Footer info={info} navigation={[{href:"/#shop",label:"Shop"},{href:"/#faq",label:"FAQ"}]}/><WhatsAppFab number={info.whatsapp}/></>
  );
}
