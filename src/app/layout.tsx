import type { Metadata } from "next";
import { Fraunces, Inter } from "next/font/google";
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

export const metadata: Metadata = {
  title: "Dhara Naturals — Sun-Dried, Slow-Pressed Oils & Farm Staples",
  description:
    "Cold-pressed groundnut, coconut, sesame and mustard oils, bilona ghee, raw multi-floral honey and sugar-free jaggery — sun-dried, single-origin and delivered pure from the farms of Andhra Pradesh.",
  keywords: [
    "Dhara Naturals",
    "cold pressed oils",
    "groundnut oil",
    "coconut oil",
    "bilona ghee",
    "raw honey",
    "jaggery powder",
    "organic India",
  ],
  icons: {
    icon: `${BASE_PATH}/logo.svg`,
  },
  openGraph: {
    title: "Dhara Naturals",
    description:
      "Sun-dried, slow-pressed oils, bilona ghee, raw honey and farm staples — delivered pure.",
    siteName: "Dhara Naturals",
    type: "website",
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
        className={`${fraunces.variable} ${inter.variable} antialiased bg-background text-foreground`}
      >
        <ThemeProvider
          attribute="class"
          defaultTheme="light"
          enableSystem={false}
          disableTransitionOnChange
        >
          {children}
          <Toaster position="bottom-right" richColors />
        </ThemeProvider>
      </body>
    </html>
  );
}
