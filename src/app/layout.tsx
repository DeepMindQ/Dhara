import type { Metadata, Viewport } from "next";
import { Fraunces, Inter, Noto_Sans_Telugu, Cinzel } from "next/font/google";
import { ThemeProvider } from "next-themes";
import { BASE_PATH } from "@/lib/asset";
import "./globals.css";
import { Toaster } from "@/components/ui/sonner";

const fraunces = Fraunces({
  variable: "--font-fraunces",
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  style: ["normal", "italic"],
});

const inter = Inter({
  variable: "--font-inter",
  subsets: ["latin"],
});

const cinzel = Cinzel({
  variable: "--font-cinzel",
  subsets: ["latin"],
  weight: ["400", "700"],
});

const telugu = Noto_Sans_Telugu({
  variable: "--font-telugu",
  subsets: ["telugu"],
  weight: ["400", "600", "700"],
});

export const viewport: Viewport = {
  themeColor: "#f7f3e9",
  width: "device-width",
  initialScale: 1,
};

const PREVIEW = process.env.NEXT_PUBLIC_BACKEND !== "1";

export const metadata: Metadata = {
  metadataBase: new URL(process.env.SITE_URL ?? (process.env.NODE_ENV === "production" ? "https://dharanatural.com" : "http://localhost:3000")),
  title: {
    default: "Dhara Naturals — గానుగ నూనె · Ganuga Nune · Wood-Pressed Oils & Farm Staples",
    template: "%s · Dhara Naturals",
  },
  description:
    "Not just oil — a legacy of purity. Ganuga-pressed (wooden ghani) groundnut, coconut, sesame and mustard oils, bilona ghee, raw multi-floral honey and sugar-free jaggery — extracted slowly, crafted naturally, delivered pure from the farms of Andhra Pradesh.",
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
    "organic India",
  ],
  alternates: {
    canonical: `${BASE_PATH}/`,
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
    url: `${BASE_PATH}/`,
    images: [
      {
        url: `${BASE_PATH}/og-image.png`,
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
    images: [`${BASE_PATH}/og-image.png`],
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" suppressHydrationWarning>
      <body
        className={`${fraunces.variable} ${inter.variable} ${cinzel.variable} ${telugu.variable} antialiased bg-background text-foreground`}
      >
        <ThemeProvider
          attribute="class"
          defaultTheme="light"
          enableSystem={false}
          disableTransitionOnChange
        >
          {PREVIEW && <div role="status" className="bg-espresso-deep px-4 py-2 text-center text-xs font-semibold text-cream">DEVELOPMENT PREVIEW — catalogue and prices are illustrative. No real orders, accounts or payments.</div>}
          {children}
          <Toaster position="bottom-center" richColors />
        </ThemeProvider>
      </body>
    </html>
  );
}
