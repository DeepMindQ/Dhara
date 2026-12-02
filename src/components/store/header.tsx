"use client";

import * as React from "react";
import Link from "next/link";
import { useTheme } from "next-themes";
import {
  Moon,
  Sun,
  ShoppingCart,
  Menu,
  BadgeCheck,
  UserRound,
  Sparkles,
} from "lucide-react";
import { Logo } from "./logo";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { useCart, cartCount } from "@/lib/cart";
import { useAuth, initialsOf } from "@/lib/auth";
import { useUI } from "@/lib/ui";
import { SearchBox } from "./search";

const NAV = [
  { href: "#shop", label: "Shop" },
  { href: "#bundles", label: "Bundles" },
  { href: "#reviews", label: "Reviews" },
  { href: "#story", label: "Our Story" },
  { href: "#faq", label: "FAQ" },
];

export function Header() {
  const { theme, setTheme } = useTheme();
  const [mounted, setMounted] = React.useState(false);
  const items = useCart((s) => s.items);
  const setCartOpen = useCart((s) => s.setCartOpen);
  const count = cartCount(items);
  const user = useAuth((s) => s.user);
  const setAccountOpen = useUI((s) => s.setAccountOpen);
  const setAuthOpen = useUI((s) => s.setAuthOpen);

  React.useEffect(() => setMounted(true), []);

  return (
    <div className="sticky top-0 z-40 w-full">
      {/* gold-ribbon announcement bar — deep cellar, gold lettering */}
      <div className="relative overflow-hidden bg-espresso-deep px-4 py-2 text-center wood-grain">
        <div
          className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-gold/70 to-transparent"
          aria-hidden="true"
        />
        <p className="mx-auto flex max-w-4xl flex-wrap items-center justify-center gap-x-3 gap-y-1 text-[0.72rem] font-bold tracking-wide text-cream sm:text-xs">
          <span className="inline-flex items-center gap-1.5">
            <Sparkles className="h-3.5 w-3.5 shrink-0 text-gold" aria-hidden="true" />
            Harvest Sale — flat ₹50 off your first order
          </span>
          <span className="inline-flex items-center gap-1 rounded-full border border-gold/50 bg-gold/10 px-2.5 py-0.5 text-[0.66rem] font-bold uppercase tracking-widest text-gold">
            code: WELCOME50
          </span>
          <span className="hidden items-center gap-1.5 sm:inline-flex">
            <BadgeCheck className="h-3.5 w-3.5 shrink-0 text-gold" aria-hidden="true" />
            COD · Sulphur-free · FREE delivery above ₹999
          </span>
        </p>
      </div>

      {/* main bar — dark walnut, engraved gold accents */}
      <header className="border-b border-gold/25 bg-espresso/92 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-3 px-4 sm:px-6 lg:px-8">
          <Link href="#top" className="shrink-0" aria-label="Dhara Naturals home">
            <Logo />
          </Link>

          <div className="hidden flex-1 justify-center px-4 lg:flex">
            <SearchBox />
          </div>

          <nav className="hidden items-center gap-1 md:flex" aria-label="Main">
            {NAV.map((n) => (
              <a
                key={n.href}
                href={n.href}
                className="group relative rounded-full px-3.5 py-2 text-sm font-semibold text-cream/75 transition-colors hover:text-gold"
              >
                {n.label}
                <span
                  aria-hidden="true"
                  className="absolute inset-x-3.5 -bottom-px h-0.5 origin-left scale-x-0 rounded-full bg-gradient-to-r from-gold to-gold-light transition-transform duration-300 group-hover:scale-x-100"
                />
              </a>
            ))}
          </nav>

          <div className="flex items-center gap-1.5 sm:gap-2">
            {mounted && (
              <Button
                variant="ghost"
                size="icon"
                className="hidden sm:inline-flex"
                aria-label={theme === "dark" ? "Switch to light mode" : "Switch to dark mode"}
                onClick={() => setTheme(theme === "dark" ? "light" : "dark")}
                className="h-10 w-10 text-cream/60 hover:text-gold"
              >
                {theme === "dark" ? (
                  <Sun className="h-[1.1rem] w-[1.1rem]" />
                ) : (
                  <Moon className="h-[1.1rem] w-[1.1rem]" />
                )}
              </Button>
            )}

            {/* account */}
            {mounted && user ? (
              <Button
                size="sm"
                onClick={() => setAccountOpen(true)}
                className="relative h-10 gap-2 rounded-full border border-gold/40 bg-gold/10 px-3.5 text-sm font-bold text-cream shadow-[0_8px_20px_-8px_rgba(0,0,0,0.6)] transition-all hover:-translate-y-0.5 hover:border-gold/70 hover:bg-gold/20"
                aria-label={`Open account for ${user.name}`}
              >
                <span className="flex h-6 w-6 items-center justify-center rounded-full bg-gradient-to-br from-gold to-gold-dark text-[0.6rem] font-bold text-espresso-deep">
                  {initialsOf(user.name)}
                </span>
                <span className="hidden max-24 truncate sm:inline">
                  {user.name.split(" ")[0]}
                </span>
              </Button>
            ) : (
              <Button
                variant="ghost"
                size="sm"
                onClick={() => setAuthOpen(true)}
                className="h-10 gap-1.5 rounded-full px-3 text-sm font-semibold text-cream/75 hover:text-gold"
                aria-label="Log in or create account"
              >
                <UserRound className="h-4 w-4" aria-hidden="true" />
                <span className="hidden sm:inline">Login</span>
              </Button>
            )}

            <Button
              size="sm"
              className="btn-sheen relative h-10 gap-2 rounded-full bg-gradient-to-r from-gold-dark via-gold to-gold-dark px-3.5 sm:px-4 text-sm font-bold text-espresso-deep shadow-[0_8px_22px_-8px_rgba(217,161,59,0.7)] transition-all hover:-translate-y-0.5 hover:shadow-[0_12px_28px_-8px_rgba(217,161,59,0.85)] active:translate-y-0"
              onClick={() => setCartOpen(true)}
              aria-label={`Open basket, ${count} items`}
            >
              <ShoppingCart className="h-4 w-4" aria-hidden="true" />
              <span className="hidden sm:inline">Basket</span>
              {count > 0 && (
                <Badge className="absolute -right-1.5 -top-1.5 h-5 min-w-5 rounded-full bg-coral px-1.5 text-[0.65rem] font-bold text-white tabular-nums shadow-md">
                  {count}
                </Badge>
              )}
            </Button>

            <div className="md:hidden">
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button
                    variant="ghost"
                    size="icon"
                    aria-label="Open menu"
                    className="h-10 w-10 text-cream/80"
                  >
                    <Menu className="h-5 w-5" />
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" className="w-44">
                  {NAV.map((n) => (
                    <DropdownMenuItem key={n.href} asChild>
                      <a href={n.href} className="w-full text-sm">
                        {n.label}
                      </a>
                    </DropdownMenuItem>
                  ))}
                </DropdownMenuContent>
              </DropdownMenu>
            </div>
          </div>
        </div>
      </header>
    </div>
  );
}
