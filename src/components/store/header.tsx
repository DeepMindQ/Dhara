"use client";

import * as React from "react";
import Link from "next/link";
import { useTheme } from "next-themes";
import {
  Moon,
  Sun,
  ShoppingCart,
  Menu,
  UserRound,
  ShoppingBasket, Tags, Truck, ChevronRight,
} from "lucide-react";
import { OfficialLogo } from "./logo";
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

export function Header({announcement="Explore our farm staples",hasBundles=false,navigation,deliveryNote="Delivery options confirmed at checkout",homeHref="#top",skipTarget="#main-content",campaignTitle}:{announcement?:string;campaignTitle?:string;hasBundles?:boolean;navigation?:{href:string;label:string}[];deliveryNote?:string;homeHref?:string;skipTarget?:string}) {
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
    <>
      <a href={skipTarget} className="sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-[70] focus:rounded-lg focus:border focus:bg-card focus:px-4 focus:py-3 focus:text-foreground">Skip to main content</a>
      <div className="relative border-b border-gold/20 bg-espresso-deep px-3 py-2 text-cream" data-shopping-process="true">
        <ol aria-label="Shopping journey" className="mx-auto grid max-w-7xl grid-cols-[1fr_auto_1fr_auto_1fr] items-center gap-1.5 text-center sm:gap-4">
          <li className="col-start-1 row-start-1 min-w-0"><a href={homeHref==="/"?"/#shop":"#shop"} className="flex flex-col items-center justify-center gap-1 text-[11px] font-semibold leading-tight sm:flex-row sm:gap-2 sm:text-xs"><ShoppingBasket className="h-4 w-4 shrink-0 text-gold-light" aria-hidden="true"/><span>{announcement||"Explore our farm staples"}</span></a></li>
          <li aria-hidden="true" className="col-start-2 row-start-1 text-gold-light"><ChevronRight className="h-4 w-4"/></li>
          <li className="col-start-3 row-start-1 flex min-w-0 flex-col items-center justify-center gap-1 text-[11px] font-semibold leading-tight sm:flex-row sm:gap-2 sm:text-xs"><Tags className="h-4 w-4 shrink-0 text-gold-light" aria-hidden="true"/><span>{campaignTitle||"See available offers at checkout"}</span></li>
          <li aria-hidden="true" className="col-start-4 row-start-1 text-gold-light"><ChevronRight className="h-4 w-4"/></li>
          <li className="col-start-5 row-start-1 flex min-w-0 flex-col items-center justify-center gap-1 text-[11px] font-semibold leading-tight sm:flex-row sm:gap-2 sm:text-xs"><Truck className="h-4 w-4 shrink-0 text-gold-light" aria-hidden="true"/><span>{deliveryNote}</span></li>
        </ol>
      </div>

      {/* main bar — linen glass over the mill */}
      <header className="sticky top-0 z-40 border-b border-border bg-background shadow-sm">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-x-3 gap-y-2 px-3 py-2 sm:px-6 lg:px-8">
          <Link href={homeHref} className="shrink-0" aria-label="Dhara Naturals home">
            <OfficialLogo priority className="w-[112px] sm:w-[156px] lg:w-[168px]"/>
          </Link>

          <div className="order-3 flex w-full min-w-0 lg:order-none lg:w-auto lg:flex-1 lg:justify-center lg:px-4">
            <SearchBox />
          </div>

          <div className="flex shrink-0 items-center gap-0.5 sm:gap-2">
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
                className="h-10 gap-1.5 rounded-full px-2.5 text-sm font-semibold text-forest/75 hover:text-leaf-dark"
                aria-label="Log in or create account"
              >
                <UserRound className="h-4 w-4" aria-hidden="true" />
                <span className="hidden sm:inline">Login</span>
              </Button>
            )}

            <Button
              size="sm"
              className="relative h-10 gap-2 rounded-full bg-primary px-3 text-sm font-bold text-primary-foreground shadow-[0_8px_22px_-8px_rgba(46,91,60,0.55),inset_0_-2px_0_rgba(0,0,0,0.22)] transition-all hover:-translate-y-0.5 hover:bg-leaf-dark hover:shadow-[0_12px_28px_-8px_rgba(46,91,60,0.7),inset_0_-2px_0_rgba(0,0,0,0.22)] active:translate-y-0 active:shadow-[inset_0_2px_5px_rgba(0,0,0,0.25)] sm:px-4"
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

            <div className="lg:hidden">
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
                <DropdownMenuContent align="end" className="max-h-[65dvh] w-56 overflow-y-auto">
                  {mounted&&<DropdownMenuItem className="min-h-11 sm:hidden" onSelect={()=>setTheme(theme==="dark"?"light":"dark")}>{theme==="dark"?"Switch to light mode":"Switch to dark mode"}</DropdownMenuItem>}
                  {(navigation??NAV.filter(n=>n.href!=="#reviews"&&(!BACKEND_ON||n.href!=="#bundles"||hasBundles))).map((n) => (
                    <DropdownMenuItem key={n.href} asChild>
                      <a href={n.href} className="flex min-h-11 w-full items-center text-sm">
                        {n.label}
                      </a>
                    </DropdownMenuItem>
                  ))}
                </DropdownMenuContent>
              </DropdownMenu>
            </div>
          </div>
        </div>
          <nav className="mx-auto hidden max-w-7xl flex-wrap items-center justify-center gap-x-5 gap-y-1 border-t border-border/70 px-4 py-1 lg:flex" aria-label="Main">
            {(navigation??NAV.filter(n=>n.href!=="#reviews"&&(!BACKEND_ON||n.href!=="#bundles"||hasBundles))).map((n) => (
              <a
                key={n.href}
                href={n.href}
                className="group relative rounded-md px-2 py-2 text-sm font-semibold text-forest/75 transition-colors hover:text-leaf-dark"
              >
                {n.label}
                <span
                  aria-hidden="true"
                  className="absolute inset-x-3.5 -bottom-px h-0.5 origin-left scale-x-0 rounded-full bg-gradient-to-r from-leaf-dark to-leaf transition-transform duration-300 group-hover:scale-x-100"
                />
              </a>
            ))}
          </nav>

      </header>
    </>
  );
}
