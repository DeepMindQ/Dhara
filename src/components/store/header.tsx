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
import { HeaderLogo } from "./logo";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  Sheet, SheetTrigger, SheetContent, SheetTitle, SheetDescription, SheetClose,
} from "@/components/ui/sheet";
import { useProductStore } from "@/lib/product-store";
import { CATEGORY_LABELS } from "@/lib/catalog";
import { asset } from "@/lib/asset";
import { Layers, History } from "lucide-react";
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
  const navItems = React.useMemo(() => navigation ?? NAV.filter(n => n.href !== "#reviews" && (!BACKEND_ON || n.href !== "#bundles" || hasBundles)), [navigation, hasBundles]);
  const headerRef = React.useRef<HTMLElement>(null);
  const [activeSection, setActiveSection] = React.useState("");
  const [compact, setCompact] = React.useState(false);
  const [menuOpen, setMenuOpen] = React.useState(false);
  const pendingCategory = React.useRef<string|null>(null);
  const pendingSection = React.useRef<string|null>(null);
  const catalogue = useProductStore(s=>s.items);
  const recentSlugs = useUI(s=>s.recentSlugs);
  const clearRecent = useUI(s=>s.clearRecent);
  const categories = React.useMemo(()=>{
    const groups = new Map<string,typeof catalogue>();
    for(const p of catalogue){const list=groups.get(p.category)??[];list.push(p);groups.set(p.category,list);}
    return [...groups].map(([id,items])=>({id,label:items[0].categoryLabel??CATEGORY_LABELS[id]??id,image:(items.find(p=>p.featured&&p.image)??items.find(p=>p.image))?.image,count:items.length,order:items[0].categoryOrder??50})).sort((a,b)=>a.order-b.order||a.label.localeCompare(b.label));
  },[catalogue]);
  const recentProducts=recentSlugs.flatMap(slug=>{const p=catalogue.find(p=>p.slug===slug);return p?[p]:[];}).slice(0,4);
  const localShop=homeHref==="#top"&&navItems.some(n=>n.href==="#shop");
  const chooseCategory=(id:string)=>{pendingCategory.current=id;setMenuOpen(false);};
  const finishCategory=(event:Event)=>{
    const id=pendingCategory.current;
    pendingCategory.current=null;
    const href=pendingSection.current;
    pendingSection.current=null;
    if(id===null){
      if(href){
        const section=document.getElementById(href.slice(1));
        if(section){
          event.preventDefault();
          if(window.location.hash!==href)window.history.pushState(null,"",href);
          section.scrollIntoView({block:"start",behavior:"instant"});
          const heading=section.querySelector<HTMLElement>("h1,h2,h3")??section;
          if(!heading.hasAttribute("tabindex"))heading.setAttribute("tabindex","-1");
          heading.focus({preventScroll:true});
        }
      }
      return;
    }
    const target=[...document.querySelectorAll<HTMLButtonElement>("#shop [data-catalogue-category]")].find(el=>el.dataset.catalogueCategory===id);
    if(!target)return;
    event.preventDefault();
    target.click();
    target.focus({preventScroll:true});
    target.scrollIntoView({block:"center",inline:"nearest",behavior:"instant"});
  };
  React.useEffect(()=>{
    const media=window.matchMedia("(min-width:1024px)");
    const closeDesktop=()=>{if(media.matches)setMenuOpen(false);};
    media.addEventListener("change",closeDesktop);
    return()=>media.removeEventListener("change",closeDesktop);
  },[]);
  // Only track local sections that actually exist; cross-page links remain normal links.
  React.useEffect(() => {
    let frame = 0;
    const update = () => {
      frame = 0;
      // Hysteresis avoids a collapse/expand loop when sticky header height changes.
      const y=window.scrollY;
      setCompact(old=>old?y>96:y>220);
      const boundary = (headerRef.current?.getBoundingClientRect().bottom ?? 0) + 32;
      let current = "", nearest = -Infinity;
      for (const {href} of navItems) {
        if (!href.startsWith("#") || href.length < 2) continue;
        const section = document.getElementById(href.slice(1));
        if (!section || !section.getClientRects().length) continue;
        const top = section.getBoundingClientRect().top;
        const anchorMargin = Number.parseFloat(window.getComputedStyle(section).scrollMarginTop) || 0;
        if (top <= Math.max(boundary, anchorMargin + 8) && top > nearest) { current = href; nearest = top; }
      }
      setActiveSection(current);
    };
    const schedule = () => { if (!frame) frame = window.requestAnimationFrame(update); };
    schedule();
    window.addEventListener("scroll", schedule, {passive:true});
    window.addEventListener("resize", schedule);
    window.addEventListener("hashchange", schedule);
    const observer = new ResizeObserver(schedule);
    observer.observe(document.body);
    return () => {
      if (frame) window.cancelAnimationFrame(frame);
      window.removeEventListener("scroll", schedule);
      window.removeEventListener("resize", schedule);
      window.removeEventListener("hashchange", schedule);
      observer.disconnect();
    };
  }, [navItems]);
  const stageClass = "flex min-h-11 w-full min-w-0 items-center justify-center gap-1 rounded-md px-1 text-center text-[11px] font-semibold leading-tight transition-colors hover:bg-gold/10 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold-light motion-reduce:transition-none sm:min-h-8 sm:flex-row sm:gap-2 sm:text-xs flex-col";
  const offerHref = navItems.find(n => n.href === "#bundles" || n.href === "/#bundles")?.href;
  const deliveryHref = navItems.find(n => n.href === "#faq" || n.href === "/#faq")?.href;

  return (
    <>
      <a href={skipTarget} className="sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-[70] focus:rounded-lg focus:border focus:bg-card focus:px-4 focus:py-3 focus:text-foreground">Skip to main content</a>
      <div className="relative border-b border-gold/20 bg-espresso-deep px-3 py-2 text-cream" data-shopping-process="true">
        <ol aria-label="Shopping journey" className="mx-auto grid max-w-7xl grid-cols-[1fr_auto_1fr_auto_1fr] items-center gap-1.5 text-center sm:gap-4">
          <li className="col-start-1 row-start-1 min-w-0"><a href={homeHref==="/"?"/#shop":"#shop"} className={stageClass}><ShoppingBasket className="h-4 w-4 shrink-0 text-gold-light" aria-hidden="true"/><span>{announcement||"Explore our farm staples"}</span></a></li>
          <li aria-hidden="true" className="col-start-2 row-start-1 text-gold-light"><ChevronRight className="h-4 w-4"/></li>
          <li className="col-start-3 row-start-1 min-w-0">{offerHref ? <a href={offerHref} className={stageClass}><Tags className="h-4 w-4 shrink-0 text-gold-light" aria-hidden="true"/><span>{campaignTitle||"See available offers at checkout"}</span></a> : <button type="button" onClick={()=>setCartOpen(true)} className={stageClass} aria-label={(campaignTitle||"See available offers at checkout")+" — review basket"}><Tags className="h-4 w-4 shrink-0 text-gold-light" aria-hidden="true"/><span>{campaignTitle||"See available offers at checkout"}</span></button>}</li>
          <li aria-hidden="true" className="col-start-4 row-start-1 text-gold-light"><ChevronRight className="h-4 w-4"/></li>
          <li className="col-start-5 row-start-1 min-w-0">{deliveryHref ? <a href={deliveryHref} className={stageClass}><Truck className="h-4 w-4 shrink-0 text-gold-light" aria-hidden="true"/><span>{deliveryNote}</span></a> : <button type="button" onClick={()=>setCartOpen(true)} className={stageClass} aria-label={deliveryNote+" — review basket"}><Truck className="h-4 w-4 shrink-0 text-gold-light" aria-hidden="true"/><span>{deliveryNote}</span></button>}</li>
        </ol>
      </div>

      {/* main bar — linen glass over the mill */}
      <header ref={headerRef} data-header-compact={compact?"true":"false"} className="group/header sticky top-0 z-40 border-b border-border bg-background shadow-sm">
        <div data-header-main-row="true" className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-x-3 gap-y-2 px-3 py-1.5 group-data-[header-compact=true]/header:gap-y-1 group-data-[header-compact=true]/header:py-0.5 sm:px-6 lg:px-8">
          <Link href={homeHref} className="shrink-0" aria-label="Dhara Naturals home">
            <HeaderLogo compact={compact}/>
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
              <Sheet open={menuOpen} onOpenChange={setMenuOpen}>
                <SheetTrigger asChild>
                  <Button variant="ghost" size="icon" aria-label="Open menu" className="h-10 w-10 text-forest/80">
                    <Menu className="h-5 w-5" aria-hidden="true"/>
                  </Button>
                </SheetTrigger>
                <SheetContent side="left" onCloseAutoFocus={finishCategory} className="w-[min(92vw,24rem)] max-w-full gap-0 overflow-y-auto bg-card pb-[env(safe-area-inset-bottom)] motion-reduce:animate-none motion-reduce:transition-none [&>[data-slot=sheet-close]]:min-h-11 [&>[data-slot=sheet-close]]:min-w-11">
                  <div className="border-b border-border bg-background px-4 pb-4 pt-5 pr-16">
                    <HeaderLogo/>
                    <SheetTitle className="mt-3 font-display text-2xl text-forest">Explore Dhara</SheetTitle>
                    <SheetDescription>Shop our catalogue and discover the story behind your kitchen staples.</SheetDescription>
                  </div>
                  <div className="space-y-5 px-4 py-4">
                    {mounted&&<Button type="button" variant="outline" className="min-h-11 w-full justify-start sm:hidden" onClick={()=>{setTheme(theme==="dark"?"light":"dark");setMenuOpen(false);}}>{theme==="dark"?<Sun aria-hidden="true"/>:<Moon aria-hidden="true"/>}{theme==="dark"?"Switch to light mode":"Switch to dark mode"}</Button>}
                    {localShop&&categories.length>0&&<section aria-label="Shop categories">
                      <h3 className="mb-2 font-display text-lg font-semibold text-forest">Shop by category</h3>
                      <div className="grid grid-cols-2 gap-2">
                        <button type="button" onClick={()=>chooseCategory("all")} className="flex min-h-11 flex-col overflow-hidden rounded-lg border bg-background text-left focus-visible:ring-2 focus-visible:ring-ring"><span className="grid aspect-[2/1] w-full place-items-center bg-sand text-leaf-dark"><Layers className="h-7 w-7" aria-hidden="true"/></span><span className="p-2 text-xs font-semibold">All products<span className="block font-normal text-muted-foreground">{catalogue.length} products</span></span></button>
                        {categories.map(c=><button key={c.id} type="button" onClick={()=>chooseCategory(c.id)} className="flex min-h-11 flex-col overflow-hidden rounded-lg border bg-background text-left focus-visible:ring-2 focus-visible:ring-ring">{c.image?<img src={asset(c.image)} alt="" loading="lazy" decoding="async" className="aspect-[2/1] w-full bg-sand object-contain"/>:<span className="grid aspect-[2/1] w-full place-items-center bg-sand"><Layers className="h-7 w-7" aria-hidden="true"/></span>}<span className="p-2 text-xs font-semibold break-words">{c.label}<span className="block font-normal text-muted-foreground">{c.count} products</span></span></button>)}
                      </div>
                    </section>}
                    <nav aria-label="Mobile main" className="space-y-1">
                      {navItems.map(n=><SheetClose key={n.href} asChild><a href={n.href} onClick={e=>{if(n.href.startsWith("#")&&document.getElementById(n.href.slice(1))){e.preventDefault();pendingSection.current=n.href;setMenuOpen(false);}}} aria-current={activeSection===n.href?"location":undefined} className="flex min-h-11 items-center justify-between gap-2 rounded-lg border-b border-border px-2 text-sm font-semibold aria-[current=location]:bg-accent aria-[current=location]:text-leaf-dark">{n.label}<ChevronRight className="h-4 w-4 shrink-0" aria-hidden="true"/></a></SheetClose>)}
                    </nav>
                    {recentProducts.length>0&&<section aria-label="Recently viewed in menu">
                      <div className="mb-2 flex items-center justify-between gap-2"><h3 className="flex items-center gap-2 font-display text-lg font-semibold text-forest"><History className="h-4 w-4" aria-hidden="true"/>Recently viewed</h3><button type="button" onClick={clearRecent} className="min-h-11 text-xs font-semibold text-leaf-dark underline">Clear history</button></div>
                      <div className="space-y-2">{recentProducts.map(p=><SheetClose key={p.id} asChild><Link href={"/products/"+encodeURIComponent(p.slug)} className="flex min-h-11 items-center gap-3 rounded-lg border bg-background p-2 text-sm font-semibold">{p.image&&<img src={asset(p.image)} alt="" width={40} height={40} loading="lazy" className="h-10 w-10 shrink-0 rounded bg-sand object-contain"/>}<span className="min-w-0 break-words">{p.name}</span></Link></SheetClose>)}</div>
                    </section>}
                  </div>
                </SheetContent>
              </Sheet>
            </div>
          </div>
        </div>
          <nav className="mx-auto hidden max-w-7xl flex-wrap items-center justify-center gap-x-5 gap-y-1 border-t border-border/70 px-4 py-1 group-data-[header-compact=true]/header:py-0 lg:flex" aria-label="Main">
            {navItems.map((n) => (
              <a
                key={n.href}
                href={n.href}
                aria-current={activeSection===n.href?"location":undefined}
                className="group relative rounded-md px-2 py-2 group-data-[header-compact=true]/header:py-1 text-sm font-semibold text-forest/75 transition-colors hover:text-leaf-dark aria-[current=location]:text-leaf-dark motion-reduce:transition-none"
              >
                {n.label}
                <span
                  aria-hidden="true"
                  className="absolute inset-x-3.5 -bottom-px h-0.5 origin-left scale-x-0 rounded-full bg-gradient-to-r from-leaf-dark to-leaf transition-transform duration-300 group-hover:scale-x-100 group-aria-[current=location]:scale-x-100 motion-reduce:transition-none"
                />
              </a>
            ))}
          </nav>

      </header>
    </>
  );
}
