"use client";

import * as React from "react";
import Link from "next/link";
import { useTheme } from "next-themes";
import { Moon, Sun, ShoppingCart, Menu, Phone } from "lucide-react";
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

const NAV = [
  { href: "#shop", label: "Shop" },
  { href: "#story", label: "Our Story" },
  { href: "#sources", label: "Sources" },
];

export function Header() {
  const { theme, setTheme } = useTheme();
  const [mounted, setMounted] = React.useState(false);
  const items = useCart((s) => s.items);
  const setCartOpen = useCart((s) => s.setCartOpen);
  const count = cartCount(items);

  React.useEffect(() => setMounted(true), []);

  return (
    <div className="sticky top-0 z-40 w-full">
      {/* announcement bar */}
      <div className="flex items-center justify-center gap-2 bg-forest px-4 py-1.5 text-center text-[0.72rem] font-medium tracking-wide text-cream/90 sm:text-xs">
        <Phone className="h-3 w-3 shrink-0" aria-hidden="true" />
        <span className="truncate">
          Sun-dried · Slow-pressed · Sulphur-free — Free delivery on orders
          above ₹999
        </span>
      </div>

      {/* main bar */}
      <header className="border-b border-border/70 bg-background/85 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-3 px-4 sm:px-6 lg:px-8">
          <Link href="#top" className="shrink-0" aria-label="Dhara Naturals home">
            <Logo />
          </Link>

          <nav className="hidden items-center gap-1 md:flex" aria-label="Main">
            {NAV.map((n) => (
              <a
                key={n.href}
                href={n.href}
                className="rounded-full px-4 py-2 text-sm font-medium text-foreground/80 transition-colors hover:bg-accent hover:text-accent-foreground"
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
                className="text-foreground/70 hover:text-foreground"
              >
                {theme === "dark" ? (
                  <Sun className="h-[1.1rem] w-[1.1rem]" />
                ) : (
                  <Moon className="h-[1.1rem] w-[1.1rem]" />
                )}
              </Button>
            )}

            <Button
              variant="outline"
              size="sm"
              className="relative h-10 gap-2 rounded-full border-primary/30 bg-secondary px-4 text-sm font-semibold text-primary hover:bg-secondary/70"
              onClick={() => setCartOpen(true)}
              aria-label={`Open basket, ${count} items`}
            >
              <ShoppingCart className="h-4 w-4" aria-hidden="true" />
              <span className="hidden sm:inline">Basket</span>
              {count > 0 && (
                <Badge className="absolute -right-1.5 -top-1.5 h-5 min-w-5 rounded-full bg-gold px-1.5 text-[0.65rem] font-bold text-white tabular-nums">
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
                    className="text-foreground/80"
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
