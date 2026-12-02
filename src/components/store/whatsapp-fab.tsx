"use client";

import * as React from "react";
import { MessageCircle } from "lucide-react";

const WA_NUMBER = "919000000000";
const WA_LINK = `https://wa.me/${WA_NUMBER}?text=${encodeURIComponent(
  "Hi Dhara Naturals! I'd like to order your wood-pressed oils."
)}`;

// Floating WhatsApp order button — the single most effective CTA for
// small Indian D2C food brands. Bottom-right, above the fold, always
// one tap from a real conversation.
export function WhatsAppFab() {
  const [mounted, setMounted] = React.useState(false);
  React.useEffect(() => setMounted(true), []);
  if (!mounted) return null;

  return (
    <a
      href={WA_LINK}
      target="_blank"
      rel="noopener noreferrer"
      aria-label="Chat with Dhara Naturals on WhatsApp"
      className="group fixed bottom-5 right-5 z-40 flex items-center gap-0 rounded-full bg-[#1FAF54] p-3.5 text-white shadow-[0_14px_30px_-8px_rgba(31,175,84,0.55)] transition-all hover:-translate-y-1 hover:bg-[#23c05e] sm:bottom-6 sm:right-6"
    >
      {/* soft pulse ring for attention, without being noisy */}
      <span
        aria-hidden="true"
        className="absolute inset-0 -z-10 rounded-full bg-[#1FAF54] opacity-60"
        style={{ animation: "dhara-wa-pulse 2.6s ease-out infinite" }}
      />
      <MessageCircle className="h-6 w-6" aria-hidden="true" />
      <span className="pointer-events-none absolute right-full top-1/2 mr-3 hidden -translate-y-1/2 whitespace-nowrap rounded-full bg-espresso-deep px-3.5 py-1.5 text-[0.72rem] font-bold text-cream opacity-0 shadow-lg transition-opacity duration-200 group-hover:opacity-100 sm:block">
        Order on WhatsApp
      </span>
    </a>
  );
}
