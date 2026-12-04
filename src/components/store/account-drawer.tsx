"use client";

import * as React from "react";
import { toast } from "sonner";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { asset } from "@/lib/asset";
import { useAuth, initialsOf } from "@/lib/auth";
import { useUI } from "@/lib/ui";
import {
  useSubs,
  subIntervalLabel,
  fmtDate,
} from "@/lib/subscriptions";
import { formatINR } from "@/lib/format";
import {
  UserRound,
  LogOut,
  PackageCheck,
  Repeat,
  Phone,
  Mail,
  Pause,
  Play,
  Trash2,
  CalendarDays,
} from "lucide-react";

type StoredOrder = {
  orderNo: string;
  total: number;
  itemCount: number;
  placedAt: string;
  customerName: string;
  email?: string;
  phone: string;
  items: { name: string; packLabel: string; unitPrice: number; qty: number }[];
};

function readOrders(): StoredOrder[] {
  try {
    return JSON.parse(localStorage.getItem("dhara-orders") ?? "[]") as StoredOrder[];
  } catch {
    return [];
  }
}

export function AccountDrawer() {
  const open = useUI((s) => s.accountOpen);
  const setAccountOpen = useUI((s) => s.setAccountOpen);
  const setAuthOpen = useUI((s) => s.setAuthOpen);
  const { user, logout } = useAuth();
  const subs = useSubs((s) => s.subs);
  const pause = useSubs((s) => s.pause);
  const resume = useSubs((s) => s.resume);
  const cancel = useSubs((s) => s.cancel);
  const [orders, setOrders] = React.useState<StoredOrder[]>([]);

  React.useEffect(() => {
    if (!open) return;

    // Server mode: real orders tied to the logged-in account.
    if (process.env.NEXT_PUBLIC_BACKEND === "1" && user) {
      fetch("/api/orders")
        .then((r) => (r.ok ? r.json() : { orders: [] }))
        .then((data) => {
          const orders = (data.orders ?? []) as Array<{
            orderNo: string;
            total: number;
            customerName: string;
            createdAt: string;
            status?: string;
            items: { name: string; packLabel: string; unitPrice: number; qty: number }[];
          }>;
          setOrders(
            orders.map((o) => ({
              orderNo: o.orderNo,
              total: o.total,
              itemCount: o.items.reduce((n, i) => n + i.qty, 0),
              placedAt: o.createdAt,
              customerName: o.customerName,
              phone: "",
              items: o.items,
            }))
          );
        })
        .catch(() => setOrders([]));
      return;
    }

    setOrders(readOrders());
  }, [open, user]);

  return (
    <Sheet open={open} onOpenChange={setAccountOpen}>
      <SheetContent className="flex w-full flex-col gap-0 overflow-y-auto sm:max-w-md">
        <SheetHeader className="pb-4">
          <SheetTitle className="flex items-center gap-2 font-display text-lg text-forest">
            <UserRound className="h-5 w-5 text-leaf-dark" aria-hidden="true" />
            Your account
          </SheetTitle>
          <SheetDescription className="text-xs">
            {user
              ? "Orders, subscriptions and your profile."
              : "Log in to track orders and monthly subscriptions."}
          </SheetDescription>
        </SheetHeader>

        {!user ? (
          <div className="flex flex-1 flex-col items-center justify-center gap-4 px-6 py-12 text-center">
            <span className="flex h-16 w-16 items-center justify-center rounded-full bg-secondary">
              <UserRound className="h-7 w-7 text-leaf-dark" aria-hidden="true" />
            </span>
            <p className="max-w-[26ch] text-sm text-muted-foreground">
              Create a free account to track orders, manage monthly refills and
              keep your reviews in one place.
            </p>
            <Button
              onClick={() => {
                setAccountOpen(false);
                setAuthOpen(true);
              }}
              className="rounded-full bg-primary font-bold text-primary-foreground shadow-[0_10px_22px_-10px_rgba(46,91,60,0.55)]"
            >
              Log in / Create account
            </Button>
          </div>
        ) : (
          <div className="flex flex-col gap-5 px-4 pb-8">
            {/* Profile card */}
            <div className="flex items-center gap-4 rounded-2xl border border-border/70 bg-card p-4">
              <span className="flex h-12 w-12 items-center justify-center rounded-full bg-primary font-display text-lg font-bold text-primary-foreground">
                {initialsOf(user.name)}
              </span>
              <div className="min-w-0 flex-1">
                <p className="truncate font-display text-[1rem] font-semibold text-forest">
                  {user.name}
                </p>
                <p className="truncate text-[0.72rem] text-muted-foreground">
                  {user.email}
                </p>
                <p className="mt-0.5 text-[0.64rem] font-medium text-muted-foreground">
                  Member since{" "}
                  {new Date(user.joinedAt).toLocaleDateString("en-IN", {
                    day: "numeric",
                    month: "short",
                    year: "numeric",
                  })}
                </p>
              </div>
            </div>

            <Tabs defaultValue="orders">
              <TabsList className="w-full rounded-full bg-secondary/70 p-1">
                <TabsTrigger
                  value="orders"
                  className="flex-1 rounded-full text-[0.74rem] font-semibold data-[state=active]:bg-card"
                >
                  Orders ({orders.length})
                </TabsTrigger>
                <TabsTrigger
                  value="subs"
                  className="flex-1 rounded-full text-[0.74rem] font-semibold data-[state=active]:bg-card"
                >
                  Subscriptions ({subs.length})
                </TabsTrigger>
              </TabsList>

              <TabsContent value="orders" className="mt-4 space-y-3">
                {orders.length === 0 ? (
                  <p className="py-8 text-center text-sm text-muted-foreground">
                    No orders yet — the harvest is waiting in the shop.
                  </p>
                ) : (
                  orders.map((o) => (
                    <div
                      key={o.orderNo}
                      className="rounded-xl border border-border/70 bg-card p-4"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <Badge className="bg-primary text-primary-foreground font-mono text-[0.66rem] tracking-wider">
                          {o.orderNo}
                        </Badge>
                        <span className="text-[0.66rem] font-medium text-muted-foreground">
                          {new Date(o.placedAt).toLocaleDateString("en-IN", {
                            day: "numeric",
                            month: "short",
                          })}
                        </span>
                      </div>
                      <p className="mt-2 text-[0.72rem] leading-relaxed text-muted-foreground">
                        {o.items
                          .map((i) => `${i.name} · ${i.packLabel} × ${i.qty}`)
                          .join(", ")}
                      </p>
                      <div className="mt-2 flex items-center justify-between">
                        <span className="text-[0.66rem] font-semibold uppercase tracking-wider text-leaf-dark">
                          {o.itemCount} item(s)
                        </span>
                        <span className="font-display text-[0.9rem] font-semibold text-forest">
                          {formatINR(o.total)}
                        </span>
                      </div>
                    </div>
                  ))
                )}
              </TabsContent>

              <TabsContent value="subs" className="mt-4 space-y-3">
                {subs.length === 0 ? (
                  <div className="py-6 text-center">
                    <p className="text-sm text-muted-foreground">
                      No subscriptions yet.
                    </p>
                    <p className="mt-1 text-[0.72rem] text-muted-foreground">
                      Pick any product and choose &ldquo;Monthly sub&rdquo; — 10% off
                      every delivery.
                    </p>
                    <Button
                      variant="outline"
                      onClick={() => setAccountOpen(false)}
                      className="mt-4 rounded-full border-gold/50 text-gold-dark hover:bg-accent/40"
                    >
                      <Repeat className="h-4 w-4" aria-hidden="true" />
                      Browse the shelf
                    </Button>
                  </div>
                ) : (
                  subs.map((s) => (
                    <div
                      key={s.id}
                      className={`rounded-xl border p-4 ${
                        s.status === "active"
                          ? "border-gold/50 bg-accent/25"
                          : "border-border/70 bg-card"
                      }`}
                    >
                      <div className="flex items-center gap-3">
                        <img
                          src={asset(s.image)}
                          alt=""
                          className="h-12 w-12 rounded-lg object-cover"
                          loading="lazy"
                        />
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-[0.8rem] font-semibold text-forest">
                            {s.name} · {s.packLabel}
                          </p>
                          <p className="text-[0.66rem] font-semibold text-gold-dark">
                            {formatINR(s.unitPrice)} · {subIntervalLabel(s.frequency)}
                          </p>
                          <p className="mt-0.5 flex items-center gap-1 text-[0.64rem] text-muted-foreground">
                            <CalendarDays className="h-3 w-3" aria-hidden="true" />
                            Next: {fmtDate(s.nextDelivery)} ·{" "}
                            {s.status === "active" ? "Active" : "Paused"}
                          </p>
                        </div>
                        {s.status === "active" ? (
                          <Badge className="bg-primary text-primary-foreground text-[0.6rem] font-bold">
                            Active
                          </Badge>
                        ) : (
                          <Badge className="bg-muted text-[0.6rem] font-bold text-muted-foreground">
                            Paused
                          </Badge>
                        )}
                      </div>
                      <div className="mt-3 flex gap-2">
                        {s.status === "active" ? (
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() => {
                              pause(s.id);
                              toast.info("Subscription paused");
                            }}
                            className="h-8 flex-1 rounded-full text-[0.7rem] font-semibold"
                          >
                            <Pause className="h-3.5 w-3.5" aria-hidden="true" />
                            Pause
                          </Button>
                        ) : (
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() => {
                              resume(s.id);
                              toast.success("Subscription resumed");
                            }}
                            className="h-8 flex-1 rounded-full text-[0.7rem] font-semibold"
                          >
                            <Play className="h-3.5 w-3.5" aria-hidden="true" />
                            Resume
                          </Button>
                        )}
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => {
                            cancel(s.id);
                            toast.info("Subscription cancelled");
                          }}
                          className="h-8 flex-1 rounded-full text-[0.7rem] font-semibold text-destructive hover:border-destructive/40 hover:text-destructive"
                        >
                          <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                          Cancel
                        </Button>
                      </div>
                    </div>
                  ))
                )}
              </TabsContent>
            </Tabs>

            <div className="space-y-1.5 rounded-xl border border-border/70 bg-card p-4 text-[0.72rem]">
              <p className="flex items-center gap-2 text-muted-foreground">
                <Mail className="h-3.5 w-3.5 shrink-0 text-gold-dark" aria-hidden="true" />
                {user.email}
              </p>
              {user.phone && (
                <p className="flex items-center gap-2 text-muted-foreground">
                  <Phone className="h-3.5 w-3.5 shrink-0 text-gold-dark" aria-hidden="true" />
                  +91 {user.phone}
                </p>
              )}
            </div>

            <Button
              variant="outline"
              onClick={() => {
                logout();
                setAccountOpen(false);
                toast.info("Logged out — see you at the next harvest");
              }}
              className="rounded-full font-semibold text-foreground/70 hover:text-destructive hover:border-destructive/40"
            >
              <LogOut className="h-4 w-4" aria-hidden="true" />
              Log out
            </Button>
          </div>
        )}
      </SheetContent>
    </Sheet>
  );
}
