"use client";

import * as React from "react";
import { toast } from "sonner";
import { z } from "zod";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form";
import {
  RadioGroup,
  RadioGroupItem,
} from "@/components/ui/radio-group";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Button } from "@/components/ui/button";
import { Separator } from "@/components/ui/separator";
import { Badge } from "@/components/ui/badge";
import { Banknote, Smartphone, Loader2, PartyPopper, PackageCheck, Phone, TicketPercent } from "lucide-react";
import { useCart, cartSubtotal } from "@/lib/cart";
import { formatINR, shippingFor } from "@/lib/format";
import { COUPONS } from "@/lib/social";
import { useAuth } from "@/lib/auth";
import type { CartItem } from "@/lib/types";

const formSchema = z.object({
  customerName: z.string().trim().min(2, "Please enter your full name"),
  phone: z
    .string()
    .trim()
    .regex(/^[6-9]\d{9}$/, "Enter a valid 10-digit Indian mobile number"),
  email: z.string().trim().email("Enter a valid email").optional().or(z.literal("")),
  address: z.string().trim().min(10, "Please enter your full address"),
  city: z.string().trim().min(2, "Please enter your city"),
  pincode: z.string().trim().regex(/^\d{6}$/, "Enter a valid 6-digit pincode"),
  notes: z.string().trim().max(500).optional().or(z.literal("")),
  paymentMethod: z.enum(["cod", "upi"]),
});

type FormValues = z.infer<typeof formSchema>;

type PlacedOrder = {
  orderNo: string;
  total: number;
  itemCount: number;
  phone: string;
};

type StoredOrder = FormValues & {
  orderNo: string;
  total: number;
  items: Pick<CartItem, "name" | "packLabel" | "unitPrice" | "qty">[];
  placedAt: string;
};

export function CheckoutDialog({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const items = useCart((s) => s.items);
  const clear = useCart((s) => s.clear);
  const user = useAuth((s) => s.user);
  const [submitting, setSubmitting] = React.useState(false);
  const [placed, setPlaced] = React.useState<PlacedOrder | null>(null);
  const [couponInput, setCouponInput] = React.useState("");
  const [coupon, setCoupon] = React.useState<
    (typeof COUPONS)[keyof typeof COUPONS] | null
  >(null);
  const [couponMsg, setCouponMsg] = React.useState("");

  const subtotal = cartSubtotal(items);
  const shipping = shippingFor(subtotal);
  const discount = coupon
    ? coupon.kind === "flat"
      ? Math.min(coupon.value, subtotal)
      : Math.round((subtotal * coupon.value) / 100)
    : 0;
  const total = subtotal + shipping - discount;

  const form = useForm<FormValues>({
    resolver: zodResolver(formSchema),
    defaultValues: {
      customerName: "",
      phone: "",
      email: "",
      address: "",
      city: "",
      pincode: "",
      notes: "",
      paymentMethod: "cod",
    },
  });

  // Prefill from the logged-in account, and keep it fresh if the user
  // logs in while the dialog is closed.
  React.useEffect(() => {
    if (user) {
      form.reset({
        customerName: form.getValues("customerName") || user.name,
        phone: form.getValues("phone") || (user.phone ?? ""),
        email: form.getValues("email") || user.email,
        address: form.getValues("address"),
        city: form.getValues("city"),
        pincode: form.getValues("pincode"),
        notes: form.getValues("notes"),
        paymentMethod: form.getValues("paymentMethod") || "cod",
      });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.email]);

  const applyCoupon = () => {
    const code = couponInput.trim().toUpperCase();
    const found = COUPONS[code];
    if (!found) {
      setCoupon(null);
      setCouponMsg("That code is not valid.");
      return;
    }
    if (subtotal < found.minSubtotal) {
      setCoupon(null);
      setCouponMsg(
        `${code} needs a minimum order of ${formatINR(found.minSubtotal)}.`
      );
      return;
    }
    setCoupon(found);
    setCouponMsg(`${code} applied — ${found.label.toLowerCase()}.`);
    toast.success(`Coupon ${code} applied!`);
  };

  const resetAll = () => {
    setPlaced(null);
    form.reset();
  };

  const onSubmit = async (values: FormValues) => {
    if (items.length === 0) {
      toast.error("Your basket is empty");
      return;
    }
    setSubmitting(true);

    const finish = (orderNo: string, total: number) => {
      setPlaced({
        orderNo,
        total,
        itemCount: items.reduce((s, i) => s + i.qty, 0),
        phone: values.phone,
      });
      clear();
      setCoupon(null);
      setCouponInput("");
      setCouponMsg("");
      toast.success("Order placed!");
      setSubmitting(false);
    };

    // Server mode: the order is written to the database (prices recomputed
    // server-side) and lands in the admin dashboard instantly.
    if (process.env.NEXT_PUBLIC_BACKEND === "1") {
      try {
        const res = await fetch("/api/orders", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({
            customerName: values.customerName,
            phone: values.phone,
            email: values.email || "",
            address: values.address,
            city: values.city,
            pincode: values.pincode,
            notes: values.notes || "",
            paymentMethod: values.paymentMethod,
            couponCode: coupon?.code ?? "",
            items: items.map((i) => ({
              productId: i.productId,
              packId: i.packId,
              qty: i.qty,
            })),
          }),
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) {
          setSubmitting(false);
          toast.error(data.error ?? "Could not place the order — please try again");
          return;
        }
        finish(data.orderNo, data.total);
        return;
      } catch {
        setSubmitting(false);
        toast.error("Server unreachable — please try again");
        return;
      }
    }

    // Static mode (GitHub Pages): orders are confirmed over phone and kept
    // on this device. No server needed.
    window.setTimeout(() => {
      const orderNo = `DHN-${Date.now().toString(36).toUpperCase().slice(-5)}`;
      const stored: StoredOrder = {
        ...values,
        orderNo,
        total,
        coupon: coupon?.code,
        items: items.map((i) => ({
          name: i.name,
          packLabel: i.packLabel,
          unitPrice: i.unitPrice,
          qty: i.qty,
        })),
        placedAt: new Date().toISOString(),
      };
      try {
        const existing = JSON.parse(
          localStorage.getItem("dhara-orders") ?? "[]"
        ) as StoredOrder[];
        localStorage.setItem(
          "dhara-orders",
          JSON.stringify([...existing, stored])
        );
      } catch {
        // storage unavailable — order confirmation still shown
      }
      finish(orderNo, total);
    }, 700);
  };

  const handleClose = (nextOpen: boolean) => {
    if (!nextOpen && placed) resetAll();
    onOpenChange(nextOpen);
  };

  return (
    <Dialog open={open} onOpenChange={handleClose}>
      <DialogContent className="max-h-[92vh] overflow-y-auto rounded-2xl sm:max-w-lg">
        {placed ? (
          <div className="flex flex-col items-center gap-3 py-6 text-center">
            <div className="flex h-16 w-16 items-center justify-center rounded-full bg-gradient-to-br from-gold to-gold-dark shadow-lg">
              <PartyPopper className="h-7 w-7 text-espresso-deep" aria-hidden="true" />
            </div>
            <DialogHeader className="items-center space-y-1.5">
              <DialogTitle className="font-display text-2xl text-forest">
                Thank you!
              </DialogTitle>
              <DialogDescription>
                Your order is on its way from the farm. We will call{" "}
                <span className="font-semibold text-forest">+91 {placed.phone}</span>{" "}
                to confirm delivery.
              </DialogDescription>
            </DialogHeader>
            <div className="mt-2 w-full space-y-3 rounded-xl border border-border/70 bg-secondary/40 p-4">
              <div className="flex items-center justify-between text-sm">
                <span className="font-medium text-muted-foreground">Order number</span>
                <Badge className="bg-primary font-mono text-xs tracking-wider text-primary-foreground">
                  {placed.orderNo}
                </Badge>
              </div>
              <div className="flex items-center justify-between text-sm">
                <span className="font-medium text-muted-foreground">Items</span>
                <span className="font-semibold tabular-nums text-forest">{placed.itemCount}</span>
              </div>
              <Separator />
              <div className="flex items-center justify-between">
                <span className="font-semibold text-forest">Amount</span>
                <span className="font-display text-lg font-semibold tabular-nums text-forest">
                  {formatINR(placed.total)}
                </span>
              </div>
            </div>
            <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
              <PackageCheck className="h-4 w-4 text-leaf-dark" aria-hidden="true" />
              Keep your order number handy for delivery updates.
            </p>
            <Button
              asChild
              variant="outline"
              className="mt-1 w-full rounded-full border-leaf/40 text-leaf-dark hover:bg-secondary"
            >
              <a href="tel:+919000000000">
                <Phone className="h-4 w-4" aria-hidden="true" />
                Call us about this order
              </a>
            </Button>
            <Button
              onClick={() => handleClose(false)}
              className="w-full rounded-full bg-primary font-bold text-primary-foreground shadow-[0_10px_24px_-10px_rgba(46,91,60,0.55)]"
            >
              Back to the shelf
            </Button>
          </div>
        ) : (
          <>
            <DialogHeader>
              <DialogTitle className="font-display text-xl text-forest">
                Checkout
              </DialogTitle>
              <DialogDescription>
                {items.length > 0
                  ? `${items.reduce((s, i) => s + i.qty, 0)} item(s) — ${formatINR(total)}`
                  : "Your basket is empty"}
              </DialogDescription>
            </DialogHeader>

            {items.length > 0 && (
              <ul className="max-h-32 space-y-1.5 overflow-y-auto rounded-xl border border-border/70 bg-secondary/30 p-3 text-xs">
                {items.map((i) => (
                  <li key={i.key} className="flex justify-between gap-2 text-muted-foreground">
                    <span className="truncate">
                      <span className="font-semibold text-forest">{i.name}</span>{" "}
                      · {i.packLabel} × {i.qty}
                    </span>
                    <span className="shrink-0 tabular-nums">
                      {formatINR(i.unitPrice * i.qty)}
                    </span>
                  </li>
                ))}
                <Separator />
                <li className="flex justify-between text-muted-foreground">
                  <span>Delivery</span>
                  <span className="tabular-nums">
                    {shipping === 0 ? "Free" : formatINR(shipping)}
                  </span>
                </li>
                {discount > 0 && (
                  <li className="flex justify-between font-semibold text-coral">
                    <span>Coupon {coupon?.code}</span>
                    <span className="tabular-nums">
                      −{formatINR(discount)}
                    </span>
                  </li>
                )}
                <li className="flex justify-between font-semibold text-forest">
                  <span>Total</span>
                  <span className="tabular-nums">{formatINR(total)}</span>
                </li>
              </ul>
            )}

            {items.length > 0 && (
              <div className="rounded-xl border border-border/70 bg-secondary/30 p-3">
                <div className="flex gap-2">
                  <div className="relative flex-1">
                    <TicketPercent
                      className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gold-dark"
                      aria-hidden="true"
                    />
                    <Input
                      value={couponInput}
                      onChange={(e) => setCouponInput(e.target.value.toUpperCase())}
                      placeholder="Coupon code — try WELCOME50"
                      className="h-9 rounded-full pl-9 text-[0.78rem] uppercase"
                      aria-label="Coupon code"
                    />
                  </div>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={applyCoupon}
                    className="h-9 rounded-full border-gold/50 font-bold text-gold-dark hover:bg-accent/40"
                  >
                    Apply
                  </Button>
                </div>
                {couponMsg && (
                  <p
                    className={`mt-1.5 text-[0.66rem] font-semibold ${
                      coupon ? "text-leaf-dark" : "text-destructive"
                    }`}
                  >
                    {couponMsg}
                  </p>
                )}
              </div>
            )}

            <Form {...form}>
              <form
                onSubmit={form.handleSubmit(onSubmit)}
                className="space-y-4"
                noValidate
              >
                <div className="grid grid-cols-2 gap-3">
                  <FormField
                    control={form.control}
                    name="customerName"
                    render={({ field }) => (
                      <FormItem className="col-span-2 sm:col-span-1">
                        <FormLabel>Full name *</FormLabel>
                        <FormControl>
                          <Input placeholder="Sita Devi" {...field} />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                  <FormField
                    control={form.control}
                    name="phone"
                    render={({ field }) => (
                      <FormItem className="col-span-2 sm:col-span-1">
                        <FormLabel>Mobile number *</FormLabel>
                        <FormControl>
                          <Input
                            inputMode="numeric"
                            placeholder="9876543210"
                            {...field}
                          />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                </div>

                <FormField
                  control={form.control}
                  name="email"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Email (optional)</FormLabel>
                      <FormControl>
                        <Input
                          type="email"
                          placeholder="you@example.com"
                          {...field}
                        />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />

                <FormField
                  control={form.control}
                  name="address"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Delivery address *</FormLabel>
                      <FormControl>
                        <Textarea
                          rows={2}
                          placeholder="House / street / locality"
                          {...field}
                        />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />

                <div className="grid grid-cols-2 gap-3">
                  <FormField
                    control={form.control}
                    name="city"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>City *</FormLabel>
                        <FormControl>
                          <Input placeholder="Bengaluru" {...field} />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                  <FormField
                    control={form.control}
                    name="pincode"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Pincode *</FormLabel>
                        <FormControl>
                          <Input
                            inputMode="numeric"
                            placeholder="560001"
                            {...field}
                          />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                </div>

                <FormField
                  control={form.control}
                  name="notes"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Delivery notes (optional)</FormLabel>
                      <FormControl>
                        <Textarea
                          rows={2}
                          placeholder="Landmark, preferred time…"
                          {...field}
                        />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />

                <FormField
                  control={form.control}
                  name="paymentMethod"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Payment *</FormLabel>
                      <FormControl>
                        <RadioGroup
                          onValueChange={field.onChange}
                          value={field.value}
                          className="grid grid-cols-2 gap-3"
                        >
                          <label className="flex cursor-pointer items-start gap-2.5 rounded-xl border border-border bg-card p-3 transition-colors has-[button[data-state=checked]]:border-leaf-dark has-[button[data-state=checked]]:bg-secondary/50">
                            <RadioGroupItem value="cod" className="mt-0.5" />
                            <span className="flex flex-col gap-0.5">
                              <span className="flex items-center gap-1.5 text-sm font-semibold text-forest">
                                <Banknote className="h-4 w-4" aria-hidden="true" />
                                Cash on delivery
                              </span>
                              <span className="text-[0.68rem] text-muted-foreground">
                                Pay when the harvest arrives
                              </span>
                            </span>
                          </label>
                          <label className="flex cursor-pointer items-start gap-2.5 rounded-xl border border-border bg-card p-3 transition-colors has-[button[data-state=checked]]:border-leaf-dark has-[button[data-state=checked]]:bg-secondary/50">
                            <RadioGroupItem value="upi" className="mt-0.5" />
                            <span className="flex flex-col gap-0.5">
                              <span className="flex items-center gap-1.5 text-sm font-semibold text-forest">
                                <Smartphone className="h-4 w-4" aria-hidden="true" />
                                UPI on delivery
                              </span>
                              <span className="text-[0.68rem] text-muted-foreground">
                                Scan &amp; pay at your door
                              </span>
                            </span>
                          </label>
                        </RadioGroup>
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />

                <Button
                  type="submit"
                  disabled={submitting || items.length === 0}
                  className="btn-sheen h-11 w-full rounded-full bg-primary text-primary-foreground shadow-[0_10px_24px_-8px_rgba(46,91,60,0.55),inset_0_-2px_0_rgba(0,0,0,0.22)] transition-all hover:-translate-y-0.5 hover:bg-leaf-dark hover:shadow-[0_14px_30px_-8px_rgba(46,91,60,0.65),inset_0_-2px_0_rgba(0,0,0,0.22)] active:translate-y-0 text-[0.95rem] font-bold disabled:opacity-50 disabled:hover:translate-y-0 disabled:hover:shadow-none"
                >
                  {submitting && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
                  {submitting ? "Placing order…" : `Place order · ${formatINR(total)}`}
                </Button>
                <p className="text-center text-[0.68rem] text-muted-foreground">
                  By placing the order you agree to be contacted about delivery.
                </p>
              </form>
            </Form>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}
