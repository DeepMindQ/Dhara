"use client";

import * as React from "react";
import Link from "next/link";
import { useTheme } from "next-themes";
import {
  Moon,
  Sun,
  ShoppingCart,
  Menu,
  Phone,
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
      {/* harvest-sale bar — deep walnut, gold lettering */}
      <div className="relative overflow-hidden bg-forest-deep px-4 py-2 text-center wood-grain">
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

      {/* main bar */}
      <header className="border-b border-border/70 bg-background/90 backdrop-blur-md">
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
                className="rounded-full px-3.5 py-2 text-sm font-semibold text-foreground/80 transition-all hover:bg-secondary hover:text-leaf-dark"
              >
                {n.label}
              </a>
            ))}
          </nav>

          <div className="flex items-center gap-1.5 sm:gap-2">
            {mounted && (
              <Button
                variant="ghost"
                size="icon"
                aria-label={theme === "dark" ? "Switch to light mode" : "Switch to dark mode"}
                onClick={() => setTheme(theme === "dark" ? "light" : "dark")}
                className="h-10 w-10 text-foreground/70 hover:text-foreground"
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
                className="relative h-10 gap-2 rounded-full bg-forest px-3.5 text-sm font-bold text-cream shadow-[0_8px_20px_-8px_rgba(43,26,12,0.6)] transition-all hover:-translate-y-0.5"
                aria-label={`Open account for ${user.name}`}
              >
                <span className="flex h-6 w-6 items-center justify-center rounded-full bg-gradient-to-br from-gold to-gold-dark text-[0.6rem] font-bold text-forest-deep">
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
                className="h-10 gap-1.5 rounded-full px-3 text-sm font-semibold text-foreground/75 hover:text-foreground"
                aria-label="Log in or create account"
              >
                <UserRound className="h-4 w-4" aria-hidden="true" />
                <span className="hidden sm:inline">Login</span>
              </Button>
            )}

            <Button
              size="sm"
              className="relative h-10 gap-2 rounded-full bg-gradient-to-r from-leaf-dark to-leaf px-4 text-sm font-bold text-white shadow-[0_8px_20px_-8px_rgba(138,90,36,0.6)] transition-all hover:-translate-y-0.5 hover:shadow-[0_10px_24px_-8px_rgba(138,90,36,0.7)]"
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
                    className="h-10 w-10 text-foreground/80"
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
