// JSON-LD structured data for the storefront — Organization, WebSite,
// Product catalog (ItemList with offers) and FAQPage. Rendered server-side
// into <script type="application/ld+json"> tags.
import { CATALOG } from "@/lib/catalog";
import { FAQS } from "@/lib/faq-data";

const SITE = "https://deepmindq.github.io/Dhara"; // static-export fallback
const isPagesExport = process.env.PAGES_EXPORT === "1";
const siteUrl = isPagesExport
  ? SITE
  : (process.env.SITE_URL ||
     (process.env.NODE_ENV === "production" ? "https://dharanatural.com" : "http://localhost:3000"));

const SITE_NAME = "Dhara Naturals";

export function StructuredData() {
  const organization = {
    "@context": "https://schema.org",
    "@type": "Organization",
    name: SITE_NAME,
    url: siteUrl,
    logo: `${siteUrl}/logo.png`,
    description:
      "Wood-pressed (ganuga) oils, bilona ghee, raw honey and unrefined jaggery — sun-dried, single-origin, cold-pressed below 40°C and delivered farm-direct across India.",
    areaServed: "IN",
    contactPoint: {
      "@type": "ContactPoint",
      contactType: "customer service",
      availableLanguage: ["English", "Telugu"],
    },
  };

  const website = {
    "@context": "https://schema.org",
    "@type": "WebSite",
    name: SITE_NAME,
    url: siteUrl,
    inLanguage: "en",
  };

  const products = {
    "@context": "https://schema.org",
    "@type": "ItemList",
    name: "Dhara Naturals — wood-pressed oils & farm staples",
    numberOfItems: CATALOG.length,
    itemListElement: CATALOG.map((c, idx) => ({
      "@type": "ListItem",
      position: idx + 1,
      item: {
        "@type": "Product",
        name: c.name,
        description: c.description,
        image: `${siteUrl}${c.image}`,
        category: c.category,
        brand: { "@type": "Brand", name: SITE_NAME },
        url: `${siteUrl}/#shop`,
        offers: {
          "@type": "Offer",
          priceCurrency: "INR",
          price: c.packs[0]?.price ?? 0,
          availability: "https://schema.org/InStock",
          itemCondition: "https://schema.org/NewCondition",
          url: `${siteUrl}/#shop`,
          seller: { "@type": "Organization", name: SITE_NAME },
        },
      },
    })),
  };

  const faq = {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: FAQS.map((f) => ({
      "@type": "Question",
      name: f.q,
      acceptedAnswer: { "@type": "Answer", text: f.a },
    })),
  };

  const blocks = [organization, website, products, faq];

  return (
    <>
      {blocks.map((b, i) => (
        <script
          key={i}
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(b) }}
        />
      ))}
    </>
  );
}
