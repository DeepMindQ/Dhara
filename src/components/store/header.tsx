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
import { useAuth, BACKEND_ON, initialsOf } from "@/lib/auth";
import { useRouter } from "next/navigation";
import { useUI } from "@/lib/ui";
import { SearchBox } from "./search";

const NAV = [
  { href: "#shop", label: "Shop" },
  { href: "#method", label: "Process" },
  { href: "#bundles", label: "Bundles" },
  { href: "#reviews", label: "Reviews" },
  { href: "#story", label: "Our Story" },
  { href: "#faq", label: "FAQ" },
];

export function Header({announcement="Explore our farm staples",hasBundles=false,navigation}:{announcement?:string;hasBundles?:boolean;navigation?:{href:string;label:string}[]}) {
  const router = useRouter();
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
      {/* walnut announcement band — the first wood anchor */}
      <div className="relative overflow-hidden bg-espresso-deep px-4 py-2 text-center wood-grain">
        <div
          className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-gold/70 to-transparent"
          aria-hidden="true"
        />
        <p className="mx-auto flex max-w-4xl flex-wrap items-center justify-center gap-x-3 gap-y-1 text-[0.72rem] font-bold tracking-wide text-cream sm:text-xs">
          <span className="inline-flex items-center gap-1.5">
            <Sparkles className="h-3.5 w-3.5 shrink-0 text-gold" aria-hidden="true" />
            {announcement||"Explore our farm staples"}
          </span>
          <span className="inline-flex items-center gap-1 rounded-full border border-gold/50 bg-gold/10 px-2.5 py-0.5 text-[0.66rem] font-bold uppercase tracking-widest text-gold">
            See available offers at checkout
          </span>
          <span className="hidden items-center gap-1.5 sm:inline-flex">
            <BadgeCheck className="h-3.5 w-3.5 shrink-0 text-gold" aria-hidden="true" />
            Delivery options confirmed at checkout
          </span>
        </p>
      </div>

      {/* main bar — linen glass over the mill */}
      <header className="border-b border-border bg-background/92 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-3 px-4 sm:px-6 lg:px-8">
          <Link href="#top" className="shrink-0" aria-label="Dhara Naturals home">
            <Logo />
          </Link>

          <div className="hidden flex-1 justify-center px-4 lg:flex">
            <SearchBox />
          </div>

          <nav className="hidden min-w-0 flex-1 items-center justify-center gap-1 2xl:flex" aria-label="Main">
            {(navigation??NAV.filter(n=>!BACKEND_ON||n.href!=="#reviews"&&(n.href!=="#bundles"||hasBundles))).map((n) => (
              <a
                key={n.href}
                href={n.href}
                className="group relative max-w-[115px] truncate rounded-full px-2 py-2 text-sm font-semibold text-forest/75 transition-colors hover:text-leaf-dark"
              >
                {n.label}
                <span
                  aria-hidden="true"
                  className="absolute inset-x-3.5 -bottom-px h-0.5 origin-left scale-x-0 rounded-full bg-gradient-to-r from-leaf-dark to-leaf transition-transform duration-300 group-hover:scale-x-100"
                />
              </a>
            ))}
          </nav>

          <div className="flex items-center gap-1.5 sm:gap-2">
            {mounted && (
              <Button
                variant="ghost"
                size="icon"
                className="hidden h-10 w-10 text-forest/60 hover:text-gold-dark sm:inline-flex"
                aria-label={theme === "dark" ? "Switch to light mode" : "Switch to dark mode"}
                onClick={() => setTheme(theme === "dark" ? "light" : "dark")}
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
                onClick={() => {
                  if (BACKEND_ON) router.push("/account");
                  else setAccountOpen(true);
                }}
                className="relative h-10 gap-2 rounded-full border border-leaf/40 bg-leaf/10 px-3.5 text-sm font-bold text-forest shadow-[0_8px_20px_-10px_rgba(59,44,24,0.35)] transition-all hover:-translate-y-0.5 hover:border-leaf/70 hover:bg-leaf/15"
                aria-label={`Open account for ${user.name}`}
              >
                <span className="flex h-6 w-6 items-center justify-center rounded-full bg-gradient-to-br from-leaf to-leaf-dark text-[0.6rem] font-bold text-cream">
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
                className="h-10 gap-1.5 rounded-full px-3 text-sm font-semibold text-forest/75 hover:text-leaf-dark"
                aria-label="Log in or create account"
              >
                <UserRound className="h-4 w-4" aria-hidden="true" />
                <span className="hidden sm:inline">Login</span>
              </Button>
            )}

            <Button
              size="sm"
              className="btn-sheen relative h-10 gap-2 rounded-full bg-primary px-3.5 text-sm font-bold text-primary-foreground shadow-[0_8px_22px_-8px_rgba(46,91,60,0.55),inset_0_-2px_0_rgba(0,0,0,0.22)] transition-all hover:-translate-y-0.5 hover:bg-leaf-dark hover:shadow-[0_12px_28px_-8px_rgba(46,91,60,0.7),inset_0_-2px_0_rgba(0,0,0,0.22)] active:translate-y-0 active:shadow-[inset_0_2px_5px_rgba(0,0,0,0.25)] sm:px-4"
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

            <div className="2xl:hidden">
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button
                    variant="ghost"
                    size="icon"
                    aria-label="Open menu"
                    className="h-10 w-10 text-forest/80"
                  >
                    <Menu className="h-5 w-5" />
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" className="w-44">
                  {(navigation??NAV.filter(n=>!BACKEND_ON||n.href!=="#reviews"&&(n.href!=="#bundles"||hasBundles))).map((n) => (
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
