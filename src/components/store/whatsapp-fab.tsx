"use client";

import * as React from "react";

import {whatsappLink} from "@/lib/public-store";

// Floating WhatsApp order button — the single most effective CTA for
// small Indian D2C food brands. Bottom-right, above the fold, always
// one tap from a real conversation.
export function WhatsAppFab({number=""}:{number?:string}) {
  const [mounted, setMounted] = React.useState(false);
  React.useEffect(() => setMounted(true), []);
  if (!mounted||!number) return null;

  return (
    <a
      href={whatsappLink(number)}
      target="_blank"
      rel="noopener noreferrer"
      aria-label="Chat with Dhara Naturals on WhatsApp"
      className="group fixed bottom-[max(1.25rem,env(safe-area-inset-bottom))] right-5 z-40 flex items-center gap-0 rounded-full bg-[#1FAF54] p-3.5 text-white shadow-[0_14px_30px_-8px_rgba(31,175,84,0.55)] transition-all hover:-translate-y-1 hover:bg-[#23c05e] sm:bottom-6 sm:right-6"
    >
      {/* soft pulse ring for attention, without being noisy */}
      <span
        aria-hidden="true"
        className="absolute inset-0 -z-10 rounded-full bg-[#1FAF54] opacity-60"
        style={{ animation: "dhara-wa-pulse 2.6s ease-out infinite" }}
      />
      <svg viewBox="0 0 24 24" fill="currentColor" className="h-7 w-7" aria-hidden="true"><path d="M12 2a9.9 9.9 0 0 0-8.56 14.86L2 22l5.26-1.38A9.99 9.99 0 1 0 12 2Zm0 18a7.99 7.99 0 0 1-4.08-1.12l-.37-.22-3.06.8.82-2.98-.24-.38A8 8 0 1 1 12 20Zm4.42-6.14c-.24-.12-1.42-.7-1.64-.78-.22-.08-.38-.12-.54.12-.16.24-.62.78-.76.94-.14.16-.28.18-.52.06-.24-.12-1.02-.38-1.94-1.2-.72-.64-1.2-1.42-1.34-1.66-.14-.24-.02-.37.1-.49l.36-.42c.12-.14.16-.24.24-.4.08-.16.04-.3-.02-.42-.06-.12-.54-1.3-.74-1.78-.19-.47-.39-.4-.54-.41h-.46c-.16 0-.42.06-.64.3-.22.24-.84.82-.84 2s.86 2.32.98 2.48c.12.16 1.7 2.6 4.11 3.65.57.25 1.02.4 1.37.51.58.19 1.1.16 1.52.1.46-.07 1.42-.58 1.62-1.14.2-.56.2-1.04.14-1.14-.06-.1-.22-.16-.46-.28Z"/></svg>
      <span className="pointer-events-none absolute right-full top-1/2 mr-3 hidden -translate-y-1/2 whitespace-nowrap rounded-full bg-espresso-deep px-3.5 py-1.5 text-[0.72rem] font-bold text-cream opacity-0 shadow-lg transition-opacity duration-200 group-hover:opacity-100 sm:block">
        Order on WhatsApp
      </span>
    </a>
  );
}
