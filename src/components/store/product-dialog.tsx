"use client";

import * as React from "react";
import { toast } from "sonner";
import {
  Dialog,
  DialogContent,
  DialogClose,
  DialogDescription,
  DialogTitle,
} from "@/components/ui/dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  MapPin,
  Plus,
  Check,
  Sparkles,
  Star,
  Repeat,
  BadgeCheck,
  Package,
  Info,
  X,ShoppingBasket,
} from "lucide-react";
import { asset } from "@/lib/asset";
import {ProductGallery} from "./product-gallery";
import { useCart } from "@/lib/cart";
import { useUI } from "@/lib/ui";
import { useAuth, BACKEND_ON } from "@/lib/auth";
import { Heart } from "lucide-react";
import { useReviews } from "@/lib/reviews";
import { formatINR } from "@/lib/format";
import {
  itemFor,
  summarize,
  similarFor,
  alsoBoughtFor,
  ALSO_BOUGHT,
  type Review,
} from "@/lib/social";
import { useProductStore } from "@/lib/product-store";
import { Stars } from "./stars";
import type { CatalogItem } from "@/lib/catalog";
import type { Product, Pack } from "@/lib/types";
import { packPurchasable } from "@/lib/catalogue-discovery";
import {remainingPackQuantity} from "@/lib/purchase-quantity";
import {QuantityControl} from "./quantity-control";
import Link from "next/link";
import {trackCommerce} from "@/lib/analytics-client";

const PREVIEW = process.env.NEXT_PUBLIC_BACKEND !== "1";

function MiniCard({
  item,
  onOpen,
  price,
  sub,
}: {
  item: CatalogItem | Product;
  onOpen: () => void;
  price: string;
  sub?: string;
}) {
  return (
    <button
      type="button"
      onClick={onOpen}
      className="group flex w-full items-center gap-3 rounded-xl border border-border/70 bg-card p-2.5 text-left transition-all hover:-translate-y-0.5 hover:border-gold/50 hover:shadow-[0_10px_22px_-12px_rgba(74,45,23,0.35)]"
    >
      <span className="relative h-14 w-14 shrink-0 overflow-hidden rounded-lg bg-sand">
        <img
          src={asset(item.image)}
          alt=""
          className="h-full w-full object-cover"
          loading="lazy"
        />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-[0.85rem] font-semibold text-forest">
          {item.name}
        </span>
        {sub && (
          <span className="block text-[0.66rem] font-medium text-muted-foreground">
            {sub}
          </span>
        )}
      </span>
      <span className="shrink-0 font-display text-[0.9rem] font-semibold text-forest">
        {price}
      </span>
    </button>
  );
}

function ReviewForm({
  slug,
  onDone,
}: {
  slug: string;
  onDone: () => void;
}) {
  const user = useAuth((s) => s.user);
  const add = useReviews((s) => s.add);
  const [author, setAuthor] = React.useState(user?.name ?? "");
  const [city, setCity] = React.useState("");
  const [rating, setRating] = React.useState(5);
  const [title, setTitle] = React.useState("");
  const [body, setBody] = React.useState("");
  const [posting, setPosting] = React.useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !body.trim()) {
      toast.error("Please fill a title and the review");
      return;
    }

    // Server mode: reviews are written to the database under the logged-in
    // account and land in the admin moderation queue.
    if (process.env.NEXT_PUBLIC_BACKEND === "1") {
      if (!user) {
        toast.error("Please log in to write a review");
        return;
      }
      setPosting(true);
      try {
        const res = await fetch("/api/reviews", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({
            productId: slug,
            rating,
            title: title.trim(),
            body: body.trim(),
            city: city.trim(),
          }),
        });
        const data = await res.json().catch(() => ({}));
        setPosting(false);
        if (!res.ok) {
          toast.error(data.error ?? "Could not post the review");
          return;
        }
        toast.success("Review submitted for moderation.");
        onDone();
      } catch {
        setPosting(false);
        toast.error("Server unreachable — please try again");
      }
      return;
    }

    if (!author.trim()) {
      toast.error("Please fill your name");
      return;
    }
    add(slug, {
      author: author.trim(),
      city: city.trim() || undefined,
      rating,
      date: new Date().toISOString().slice(0, 10),
      title: title.trim(),
      body: body.trim(),
    });
    toast.success("Thank you! Your review is live.");
    onDone();
  };

  return (
    <form onSubmit={submit} className="space-y-3">
      {process.env.NEXT_PUBLIC_BACKEND === "1" ? (
        <p className="text-[0.72rem] font-semibold text-leaf-dark">
          Posting as {user?.name ?? user?.email ?? "guest"} — reviews are linked to your account.
        </p>
      ) : (
        <div className="grid gap-3 sm:grid-cols-2">
          <Input
            required
            placeholder="Your name *"
            value={author}
            onChange={(e) => setAuthor(e.target.value)}
          />
          <Input
            placeholder="City (optional)"
            value={city}
            onChange={(e) => setCity(e.target.value)}
          />
        </div>
      )}
      {process.env.NEXT_PUBLIC_BACKEND === "1" && (
        <Input
          placeholder="City (optional)"
          value={city}
          onChange={(e) => setCity(e.target.value)}
          className="sm:max-w-[50%]"
        />
      )}
      <div className="flex items-center gap-2">
        <span className="text-[0.75rem] font-semibold text-foreground/80">
          Your rating
        </span>
        <span className="flex items-center gap-1" role="radiogroup" aria-label="Rating">
          {[1, 2, 3, 4, 5].map((i) => (
            <button
              key={i}
              type="button"
              role="radio"
              aria-checked={rating === i}
              aria-label={`${i} star${i > 1 ? "s" : ""}`}
              onClick={() => setRating(i)}
              className="rounded-md p-0.5 transition-transform hover:scale-110"
            >
              <Star
                className={
                  i <= rating
                    ? "h-5 w-5 fill-gold text-gold"
                    : "h-5 w-5 fill-transparent text-gold/40"
                }
              />
            </button>
          ))}
        </span>
      </div>
      <Input
        required
        placeholder="Review title *"
        value={title}
        onChange={(e) => setTitle(e.target.value)}
      />
      <Textarea
        required
        rows={3}
        placeholder="How does it taste at home? What did you cook with it? *"
        value={body}
        onChange={(e) => setBody(e.target.value)}
      />
      <Button
        type="submit"
        disabled={posting}
        className="h-10 w-full rounded-full bg-primary font-bold text-primary-foreground shadow-[0_10px_22px_-10px_rgba(46,91,60,0.55)]"
      >
        {posting ? "Posting…" : "Post review"}
      </Button>
    </form>
  );
}

function ReviewList({ reviews }: { reviews: Review[] }) {
  if (reviews.length === 0) {
    return (
      <p className="py-6 text-center text-sm text-muted-foreground">
        No reviews yet — be the first to write one.
      </p>
    );
  }
  return (
    <ul className="space-y-4">
      {reviews.map((r) => (
        <li
          key={r.id}
          className={`rounded-xl border p-4 ${
            r.id.startsWith("my-")
              ? "border-gold/50 bg-accent/25"
              : "border-border/70 bg-card"
          }`}
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <span className="flex h-8 w-8 items-center justify-center rounded-full bg-primary text-[0.7rem] font-bold text-primary-foreground">
                {r.author
                  .split(/\s+/)
                  .slice(0, 2)
                  .map((w) => w[0])
                  .join("")
                  .toUpperCase()}
              </span>
              <div>
                <p className="text-[0.8rem] font-semibold text-forest">
                  {r.author}
                  {r.city ? (
                    <span className="font-normal text-muted-foreground">
                      {" "}
                      · {r.city}
                    </span>
                  ) : null}
                </p>
                <p className="text-[0.66rem] text-muted-foreground">
                  {new Date(r.date).toLocaleDateString("en-IN", {
                    day: "numeric",
                    month: "short",
                    year: "numeric",
                  })}
                </p>
              </div>
            </div>
            <Stars value={r.rating} size={13} />
          </div>
          <p className="mt-2.5 text-[0.85rem] font-bold text-forest">{r.title}</p>
          <p className="mt-1 text-[0.8rem] leading-relaxed text-muted-foreground">
            {r.body}
          </p>
          {r.verified && (
            <p className="mt-2 flex items-center gap-1 text-[0.66rem] font-semibold text-leaf-dark">
              <BadgeCheck className="h-3.5 w-3.5" aria-hidden="true" />
              Verified purchase
            </p>
          )}
        </li>
      ))}
    </ul>
  );
}

export function ProductDialog() {
  const slug = useUI((s) => s.productSlug);
  const preferredPackId=useUI(s=>s.preferredPackId);
  const closeProduct = useUI((s) => s.closeProduct);
  const openProduct = useUI((s) => s.openProduct);
  const addToCart = useCart((s) => s.add);
  const cartItems=useCart(s=>s.items);
  const products = useProductStore((s) => s.items);
  const [serverReviews, setServerReviews] = React.useState<Review[]>([]);
  const [packIdx, setPackIdx] = React.useState(0);
  const [quantity,setQuantity]=React.useState(1);
  const [writing, setWriting] = React.useState(false);
  const user = useAuth((s) => s.user);
  const [wished, setWished] = React.useState(false);
  const [wishBusy,setWishBusy]=React.useState(false);

  const item = slug
    ? (products.find((p) => p.slug === slug) ?? (PREVIEW?itemFor(slug):undefined))
    : undefined;

  React.useEffect(() => {
    const selected=useProductStore.getState().items.find(p=>p.slug===slug)??(PREVIEW&&slug?itemFor(slug):undefined);
    setPackIdx(Math.max(0,selected?.packs.findIndex(p=>p.id===preferredPackId)??0));
    setQuantity(1);
    setWriting(false);
    setWished(false);
    let live=true;
    if (BACKEND_ON && user && slug) {
      fetch("/api/account/wishlist")
        .then((r) => (r.ok ? r.json() : { items: [] }))
        .then((d) => {
          if(!live)return;
          setWished(
            ((d.items ?? []) as { product: { slug: string } }[]).some(
              (w) => w.product.slug === slug
            )
          );
        })
        .catch(() => {});
    }
    return()=>{live=false;};
  }, [slug, user,preferredPackId]);

  // Server mode: live review list from the database (re-fetched after a
  // review is posted). Static mode keeps using the bundled seeds.
  const backend = process.env.NEXT_PUBLIC_BACKEND === "1";
  React.useEffect(() => {
    if (!backend || !slug) {
      setServerReviews([]);
      return;
    }
    let live = true;
    setServerReviews([]);
    fetch(`/api/reviews?slug=${encodeURIComponent(slug)}`)
      .then((r) => (r.ok ? r.json() : { reviews: [] }))
      .then((d) => {
        if (!live) return;
        setServerReviews(
          ((d.reviews ?? []) as Array<{
            id: string;
            author: string;
            city?: string | null;
            rating: number;
            title: string;
            body: string;
            verified: boolean;
            createdAt: string;
          }>).map((r) => ({
            id: r.id,
            author: r.author,
            city: r.city ?? undefined,
            rating: r.rating,
            date: String(r.createdAt ?? "").slice(0, 10),
            title: r.title,
            body: r.body,
            verified: r.verified,
          }))
        );
      })
      .catch(() => {});
    return () => {
      live = false;
    };
  }, [slug, writing, backend]);

  if (!item) return null;
  const pack: Pack | undefined = item.packs[packIdx] ?? item.packs[0];
  const purchasable = packPurchasable(pack, backend);
  const maxQty=remainingPackQuantity(item.id,pack,cartItems,backend),qty=maxQty>0?Math.min(quantity,maxQty):0;
  const reviews:Review[]=backend?serverReviews:[];
  const seeded=summarize(reviews);
  const similar: Product[] = products.length
    ? products
        .filter((p) => p.slug !== item.slug && p.category === item.category)
        .slice(0, 4)
    : (similarFor(item.slug).map((c) => ({ ...c, id: c.slug })) as Product[]);
  const alsoBought: Product[] = products.length
    ? ((ALSO_BOUGHT[item.slug] ?? [])
        .map((s) => products.find((p) => p.slug === s))
        .filter(Boolean) as Product[])
    : (alsoBoughtFor(item.slug).map((c) => ({ ...c, id: c.slug })) as Product[]);

  const handleAdd = (reviewBasket=false) => {
    if (!pack || !purchasable||qty<1) return;
    if(qty>remainingPackQuantity(item.id,pack,useCart.getState().items,backend)||!addToCart(item, pack, qty)) {toast.info("Basket quantity limit reached");return;}
    trackCommerce("add_to_cart",[{item_id:item.id+":"+pack.id,price:pack.price,quantity:qty}]);
    toast.success(`${qty} × ${item.name} · ${pack.label} added to basket`, {
      description: formatINR(Math.round(pack.price*100)*qty/100),
    });
    if(reviewBasket){closeProduct();useCart.getState().setCartOpen(true);}
  };

  const handleAddAll = () => {
    if (!pack || !purchasable || alsoBought.some(other=>!packPurchasable(other.packs[0],backend))) return;
    let count=0;
    for (const other of alsoBought) {
      const p = other.packs[0];
      if (p && addToCart(other, p, 1)) count++;
    }
    if (addToCart(item, pack, 1)) count++;
    if(count)toast.success(`${count} items added to basket`);else toast.info("Basket quantity limit reached");
  };

  return (
    <Dialog open={!!slug} onOpenChange={(o) => !o && closeProduct()}>
      <DialogContent showCloseButton={false} data-premium-quick-view="true" className="max-h-[94dvh] gap-0 overflow-y-auto overscroll-contain rounded-2xl border-border bg-background p-0 max-sm:top-0 max-sm:left-0 max-sm:h-[100dvh] max-sm:max-h-[100dvh] max-sm:max-w-none max-sm:translate-x-0 max-sm:translate-y-0 max-sm:rounded-none sm:max-w-5xl">
        <div className="sticky top-0 z-30 flex items-center justify-between border-b bg-background px-4 py-1"><span className="font-display text-sm font-semibold text-forest">Product quick view</span><DialogClose asChild><button type="button" aria-label="Close" className="flex h-11 w-11 items-center justify-center rounded-full border bg-card text-forest"><X className="h-5 w-5" aria-hidden="true"/></button></DialogClose></div>
        <div className="grid items-start gap-0 md:grid-cols-[0.9fr_1.1fr]">
          {/* Left: image */}
          <div className="relative min-h-0 min-w-0 bg-card md:sticky md:top-0 md:border-r md:border-border/60">
            <ProductGallery key={item.slug} name={item.name} image={item.image} gallery={"gallery" in item?item.gallery:undefined}/>
            <div className="absolute left-3 top-3 flex flex-col gap-2">
              {item.featured && (
                <Badge className="gap-1 rounded-full bg-gradient-to-r from-gold-dark via-gold to-gold-dark px-2.5 py-1 text-[0.62rem] font-bold uppercase tracking-wider text-espresso-deep shadow-md">
                  <Sparkles className="h-3 w-3" aria-hidden="true" />
                  Featured
                </Badge>
              )}
              {item.material&&<Badge className="gap-1 rounded-full bg-espresso px-2.5 py-1 text-[0.62rem] font-bold uppercase tracking-wider text-cream shadow-md"><Package className="h-3 w-3" aria-hidden="true"/>{item.material}</Badge>}
            </div>
          </div>

          {/* Right: details */}
          <div className="flex min-w-0 flex-col p-4 pt-8 sm:p-6">
            <div className="flex flex-wrap items-center gap-2">
              <Badge className="gap-1 rounded-full border-transparent bg-leaf-dark px-3 py-1 text-[0.64rem] font-bold uppercase tracking-[0.14em] text-white">
                {"categoryLabel" in item && item.categoryLabel ? item.categoryLabel : item.category}
              </Badge>
              <span className="flex items-center gap-1 text-[0.7rem] font-semibold uppercase tracking-wide text-leaf-dark">
                <MapPin className="h-3 w-3" aria-hidden="true" />
                {item.source}
              </span>
            </div>

            <DialogTitle className="mt-2.5 font-display text-2xl font-semibold tracking-tight text-forest">
              {item.name}
            </DialogTitle>
            <DialogDescription className="mt-1 text-sm text-muted-foreground">{item.tagline||"Product details and pack options"}</DialogDescription>

            <div className="mt-3 flex items-center gap-2">{seeded.count>0?<>
              <Stars value={seeded.avg} size={16} />
              <span className="text-[0.78rem] font-bold text-forest">
                {seeded.avg.toFixed(1)}
              </span>
              <span className="text-[0.74rem] font-medium text-muted-foreground">
                · {seeded.count} reviews
              </span></>:<span className="text-xs text-muted-foreground">No published reviews yet</span>}
            </div>

            <p className="mt-3 text-[0.83rem] leading-relaxed text-foreground/80">
              {item.description}
            </p>

            {/* Pack selector */}
            <div
              role="group"
              aria-label={`Pack sizes for ${item.name}`}
              className="mt-4 flex flex-wrap gap-1.5"
            >
              {item.packs.map((p, i) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => {setPackIdx(i);setQuantity(1);}}
                  aria-pressed={i === packIdx}
                  className={`min-h-11 rounded-full border px-3.5 py-1.5 text-[0.75rem] font-bold transition-colors ${
                    i === packIdx
                      ? "border-transparent bg-primary text-primary-foreground shadow-[0_6px_14px_-6px_rgba(46,91,60,0.55)]"
                      : "border-border bg-card text-muted-foreground hover:border-gold/60 hover:text-leaf-dark"
                  }`}
                >
                  {p.sub||p.label}<span className="ml-1 text-xs font-medium">{formatINR(p.price)}</span>
                </button>
              ))}
            </div>

            <div className="mt-4 rounded-xl border bg-card p-3.5">
              <div className="flex flex-wrap items-end justify-between gap-3"><div><p className="text-xs font-semibold text-muted-foreground">Selected pack: {pack?.label??"—"}</p><p className="mt-1 font-display text-2xl font-semibold text-forest">{pack?formatINR(pack.price):"—"}</p>{pack?.perUnit&&<p className="text-xs text-muted-foreground">{pack.perUnit}</p>}</div><p role="status" className="text-xs font-semibold text-leaf-dark">{!purchasable?"Out of stock":maxQty===0?"Basket limit reached":backend?"In stock":"Catalogue preview"}</p></div>
              <div className="mt-3"><QuantityControl value={quantity} max={maxQty} onChange={setQuantity}/></div>
              <div className="mt-3 flex flex-wrap items-center gap-2"><Button onClick={()=>handleAdd()} disabled={!purchasable||maxQty<=0} size="lg" className="min-h-12 flex-1 rounded-full bg-primary px-4 font-semibold text-primary-foreground"><Plus className="h-4 w-4" aria-hidden="true"/>{!purchasable?"Out of stock":maxQty===0?"Basket limit reached":"Add to basket"}</Button>
              {BACKEND_ON && user && (
                <Button
                  variant="outline"
                  size="icon"
                  aria-label={wished ? "Remove from wishlist" : "Save to wishlist"}
                  aria-pressed={wished}
                  disabled={wishBusy}
                  onClick={async () => {
                    if (!item||wishBusy) return;
                    setWishBusy(true);
                    try{
                    const next = !wished;
                    const res = await fetch("/api/account/wishlist", {
                      method: next ? "POST" : "DELETE",
                      headers: { "content-type": "application/json" },
                      body: JSON.stringify({ productId: item.slug }),
                    });
                    if (res.ok) {
                      if(useUI.getState().productSlug===item.slug)setWished(next);
                      toast.success(next ? "Saved to your wishlist" : "Removed from wishlist");
                    } else {
                      toast.error("Could not update the wishlist");
                    }
                    }catch{toast.error("Connection interrupted. Please try again.");}finally{setWishBusy(false);}
                  }}
                  className={`h-12 w-12 rounded-full border-2 ${
                    wished
                      ? "border-coral/60 bg-coral/10 text-coral"
                      : "border-border bg-card text-forest/50 hover:text-coral"
                  }`}
                >
                  <Heart className={`h-5 w-5 ${wished ? "fill-coral" : ""}`} aria-hidden="true" />
                </Button>
              )}
            </div>

              <Button onClick={()=>handleAdd(true)} disabled={!purchasable||maxQty<=0} variant="outline" className="mt-2 min-h-11 w-full rounded-full"><ShoppingBasket className="h-4 w-4" aria-hidden="true"/>Buy now — review basket</Button>
              <p className="mt-2 text-xs text-muted-foreground">{pack&&qty>0?"Selected quantity total: "+formatINR(Math.round(pack.price*100)*qty/100):"Choose an available pack."}</p>
              <button type="button" disabled className="mt-3 flex min-h-10 w-full items-center gap-2 rounded-lg border px-3 text-left text-xs text-muted-foreground"><Repeat className="h-4 w-4" aria-hidden="true"/>Monthly sub · Not currently available</button>
            </div>
            <Link href={"/products/"+encodeURIComponent(item.slug)} onClick={closeProduct} className="mt-3 inline-flex min-h-10 items-center justify-center rounded-full border border-primary px-4 text-sm font-semibold text-leaf-dark">View full product details</Link>
            {/* Kitchen intelligence — how it's made & how to use it */}
            {item.specs && (
              <div className="mt-4 rounded-2xl border border-border bg-card p-4">
                <div className="flex items-center gap-2">
                  <span className="flex h-6 w-6 items-center justify-center rounded-full border border-leaf/30 bg-leaf/10 text-leaf-dark">
                    <Info className="h-3.5 w-3.5" aria-hidden="true" />
                  </span>
                  <span className="text-[0.64rem] font-bold uppercase tracking-[0.18em] text-leaf-dark">
                    How it&rsquo;s made &amp; how to use it
                  </span>
                </div>
                <dl className="mt-3 grid grid-cols-2 gap-x-4 gap-y-2.5">
                  {[
                    ["Method", item.specs.method],
                    ["Temperature", item.specs.temp],
                    ...(item.specs.smokePoint
                      ? ([["Smoke point", item.specs.smokePoint]] as [string, string][])
                      : []),
                    ["Best for", item.specs.bestFor],
                    ...(item.specs.settling
                      ? ([["Settling", item.specs.settling]] as [string, string][])
                      : []),
                    ["Shelf life", item.specs.shelfLife],
                  ].map(([k, v]) => (
                    <div key={k} className="min-w-0">
                      <dt className="text-[0.6rem] font-bold uppercase tracking-[0.14em] text-muted-foreground">
                        {k}
                      </dt>
                      <dd className="mt-0.5 text-[0.76rem] font-medium leading-snug text-forest">
                        {v}
                      </dd>
                    </div>
                  ))}
                </dl>
                {item.specs.note && (
                  <p className="mt-3 flex items-start gap-1.5 border-t border-dashed border-border pt-2.5 text-[0.7rem] leading-relaxed text-muted-foreground">
                    <Sparkles className="mt-0.5 h-3 w-3 shrink-0 text-gold-dark" aria-hidden="true" />
                    {item.specs.note}
                  </p>
                )}
              </div>
            )}

            {/* Food label — ingredients, allergens, FSSAI (compliance) */}
            {(item.ingredients || item.allergens || item.netQty || item.storageNote) && (
              <div className="mt-3 rounded-2xl border border-border bg-card p-4">
                <span className="text-[0.64rem] font-bold uppercase tracking-[0.18em] text-muted-foreground">
                  Food information
                </span>
                <dl className="mt-2.5 space-y-2">
                  {item.netQty && (
                    <div>
                      <dt className="text-[0.6rem] font-bold uppercase tracking-[0.14em] text-muted-foreground">
                        Net quantity
                      </dt>
                      <dd className="text-[0.76rem] font-medium text-forest">{item.netQty}</dd>
                    </div>
                  )}
                  {item.ingredients && (
                    <div>
                      <dt className="text-[0.6rem] font-bold uppercase tracking-[0.14em] text-muted-foreground">
                        Ingredients
                      </dt>
                      <dd className="text-[0.76rem] leading-relaxed text-forest">{item.ingredients}</dd>
                    </div>
                  )}
                  {item.allergens && (
                    <div>
                      <dt className="text-[0.6rem] font-bold uppercase tracking-[0.14em] text-muted-foreground">
                        Allergen advice
                      </dt>
                      <dd className="text-[0.76rem] leading-relaxed text-gold-dark">
                        Contains: {item.allergens}
                      </dd>
                    </div>
                  )}
                  {item.storageNote && (
                    <div>
                      <dt className="text-[0.6rem] font-bold uppercase tracking-[0.14em] text-muted-foreground">
                        Storage
                      </dt>
                      <dd className="text-[0.76rem] leading-relaxed text-forest">{item.storageNote}</dd>
                    </div>
                  )}
                  <div>
                    <dt className="text-[0.6rem] font-bold uppercase tracking-[0.14em] text-muted-foreground">
                      Batch &amp; FSSAI
                    </dt>
                    <dd className="text-[0.72rem] leading-relaxed text-muted-foreground">
                      Every bottle is batch-coded with a manufacturing and best-before date printed on the
                      label. {item.fssaiLicence ? `FSSAI Lic. No. ${item.fssaiLicence}.` : ""}
                    </dd>
                  </div>
                </dl>
              </div>
            )}

            {/* Tabs: reviews / similar / bought together */}
            <Tabs defaultValue="reviews" className="mt-6">
              <TabsList className="w-full rounded-full bg-secondary/70 p-1">
                <TabsTrigger
                  value="reviews"
                  className="rounded-full text-[0.74rem] font-semibold data-[state=active]:bg-card"
                >
                  Reviews ({seeded.count})
                </TabsTrigger>
                <TabsTrigger
                  value="similar"
                  className="rounded-full text-[0.74rem] font-semibold data-[state=active]:bg-card"
                >
                  Similar items
                </TabsTrigger>
                <TabsTrigger
                  value="together"
                  className="rounded-full text-[0.74rem] font-semibold data-[state=active]:bg-card"
                >
                  Pair with
                </TabsTrigger>
              </TabsList>

              <TabsContent value="reviews" className="mt-4">
                <div className="mb-4 flex items-center justify-between gap-3 rounded-xl border border-border/70 bg-card p-3.5">
                  <div className="flex items-center gap-3">
                    <span className="font-display text-3xl font-semibold text-forest">
                      {seeded.avg.toFixed(1)}
                    </span>
                    <div>
                      <Stars value={seeded.avg} size={13} />
                      <p className="mt-0.5 text-[0.68rem] font-medium text-muted-foreground">
                        {seeded.count} reviews
                      </p>
                    </div>
                  </div>
                  <div className="hidden w-40 space-y-1 sm:block">
                    {[5, 4, 3, 2, 1].map((star) => {
                      const n = seeded.dist[star - 1];
                      const pct = seeded.count ? (n / seeded.count) * 100 : 0;
                      return (
                        <div key={star} className="flex items-center gap-1.5">
                          <span className="w-3 text-[0.62rem] font-bold text-muted-foreground">
                            {star}
                          </span>
                          <span className="h-1.5 flex-1 overflow-hidden rounded-full bg-sand">
                            <span
                              className="block h-full rounded-full bg-gold"
                              style={{ width: `${pct}%` }}
                            />
                          </span>
                        </div>
                      );
                    })}
                  </div>
                </div>

                {writing ? (
                  <ReviewForm
                    slug={item.slug}
                    onDone={() => setWriting(false)}
                  />
                ) : (
                  <>
                    <Button
                      variant="outline"
                      size="sm"
                      disabled={PREVIEW}
                      onClick={() => setWriting(true)}
                      className="h-9 w-full rounded-full border-gold/50 text-[0.78rem] font-bold text-gold-dark hover:bg-accent/40"
                    >
                      <Star className="h-3.5 w-3.5" aria-hidden="true" />
                      Write a review
                    </Button>
                    <div className="mt-4 max-h-64 overflow-y-auto pr-1">
                      <ReviewList reviews={reviews} />
                    </div>
                  </>
                )}
              </TabsContent>

              <TabsContent value="similar" className="mt-4 space-y-2">
                {similar.map((s) => (
                  <MiniCard
                    key={s.slug}
                    item={s}
                    price={formatINR(s.packs[0]?.price ?? 0)}
                    sub={`${s.packs[0]?.sub ?? ""} · ${s.source}`}
                    onOpen={() => openProduct(s.slug)}
                  />
                ))}
                {similar.length === 0 && (
                  <p className="py-4 text-center text-sm text-muted-foreground">
                    Nothing similar right now.
                  </p>
                )}
              </TabsContent>

              <TabsContent value="together" className="mt-4">
                <p className="mb-3 text-[0.72rem] font-bold uppercase tracking-wider text-muted-foreground">
                  Suggested pairings for {item.name}
                </p>
                <div className="space-y-2">
                  {alsoBought.map((s) => (
                    <MiniCard
                      key={s.slug}
                      item={s}
                      price={formatINR(s.packs[0]?.price ?? 0)}
                      sub={s.packs[0]?.label}
                      onOpen={() => openProduct(s.slug)}
                    />
                  ))}
                </div>
                <Button
                  onClick={handleAddAll}
                  disabled={!purchasable||alsoBought.some(other=>!packPurchasable(other.packs[0],backend))}
                  className="btn-sheen mt-4 h-10 w-full gap-1.5 rounded-full bg-primary text-primary-foreground shadow-[0_10px_24px_-8px_rgba(46,91,60,0.55),inset_0_-2px_0_rgba(0,0,0,0.22)] transition-all hover:-translate-y-0.5 hover:bg-leaf-dark hover:shadow-[0_14px_30px_-8px_rgba(46,91,60,0.65),inset_0_-2px_0_rgba(0,0,0,0.22)] active:translate-y-0 font-bold"
                >
                  <Check className="h-4 w-4" aria-hidden="true" />
                  Add all {alsoBought.length + 1} to basket ·{" "}
                  {formatINR(
                    alsoBought.reduce((t, s) => t + (s.packs[0]?.price ?? 0), 0) +
                      (pack?.price ?? 0)
                  )}
                </Button>
              </TabsContent>
            </Tabs>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
