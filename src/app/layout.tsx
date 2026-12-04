import type { Metadata, Viewport } from "next";
import { ThemeProvider } from "next-themes";
import { indexingAllowed, publicUrl } from "@/lib/seo";
import { BASE_PATH } from "@/lib/asset";
import "./globals.css";
import { Toaster } from "@/components/ui/sonner";

export const viewport: Viewport = {
  themeColor: "#f7f3e9",
  width: "device-width",
  initialScale: 1,
};

const PREVIEW = !indexingAllowed();

export const metadata: Metadata = {
  metadataBase: new URL(process.env.SITE_URL ?? (process.env.NODE_ENV === "production" ? "https://dharanatural.com" : "http://localhost:3000")),
  title: {
    default: "Dhara Naturals — గానుగ నూనె · Ganuga Nune · Wood-Pressed Oils & Farm Staples",
    template: "%s · Dhara Naturals",
  },
  description:
    "Explore Dhara Naturals wood-pressed groundnut, coconut, sesame and mustard oils, bilona ghee, honey, jaggery and farm staples. Compare pack sizes and product information.",
  applicationName: "Dhara Naturals",
  category: "food",
  keywords: [
    "Dhara Naturals",
    "ganuga nune",
    "గానుగ నూనె",
    "wood pressed oils",
    "cold pressed oils",
    "ganuga oil",
    "wooden ghani oil",
    "groundnut oil",
    "coconut oil",
    "sesame oil",
    "bilona ghee",
    "raw honey",
    "jaggery powder",
    "unrefined oils India",
  ],
  alternates: {
    canonical: process.env.SITE_URL??(process.env.NODE_ENV==="production"?"https://dharanatural.com":"http://localhost:3000"),
  },
  robots: PREVIEW ? { index: false, follow: false } : {
    index: true,
    follow: true,
    googleBot: {
      index: true,
      follow: true,
      "max-image-preview": "large",
      "max-snippet": -1,
    },
  },
  icons: {
    icon: `${BASE_PATH}/logo.png`,
    apple: `${BASE_PATH}/apple-touch-icon.png`,
  },
  openGraph: {
    title: "Dhara Naturals — గానుగ నూనె",
    description:
      "Ganuga-pressed oils, bilona ghee, raw honey and farm staples — delivered pure.",
    siteName: "Dhara Naturals",
    locale: "en_IN",
    type: "website",
    url: publicUrl("/"),
    images: [
      {
        url: publicUrl("/og-image.png"),
        width: 1200,
        height: 630,
        alt: "Dhara Naturals — wood-pressed oils, bilona ghee, raw honey, farm-direct",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: "Dhara Naturals — గానుగ నూనె · Wood-Pressed & Pure",
    description:
      "Ganuga-pressed oils, bilona ghee, raw honey — sun-dried, single-origin, delivered pure.",
    images: [publicUrl("/og-image.png")],
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        {/* Root App Router layout is shared by every route; browser CSS avoids flaky build-time font fetch. */}
        <link rel="preconnect" href="https://fonts.googleapis.com"/>
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous"/>
        {/* eslint-disable-next-line @next/next/no-page-custom-font */}
        <link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Cinzel:wght@400;700&family=Fraunces:ital,wght@0,400;0,500;0,600;0,700;1,400;1,500;1,600;1,700&family=Inter:wght@400;500;600;700&family=Noto+Sans+Telugu:wght@400;600;700&display=swap" /></head>
      <body
        className="antialiased bg-background text-foreground"
      >
        <ThemeProvider
          attribute="class"
          defaultTheme="light"
          enableSystem={false}
          disableTransitionOnChange
        >
          {children}
          <Toaster position="bottom-center" />
        </ThemeProvider>
      </body>
    </html>
  );
}
