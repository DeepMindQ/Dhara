"use client";
import {visitHeader} from "@/lib/commerce-visit-client";
import {trackConfirmedOrder} from "@/lib/analytics-client";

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
import { Banknote, Smartphone, Loader2, PartyPopper, PackageCheck, Phone, TicketPercent, CreditCard, MapPin, FlaskConical, Clock } from "lucide-react";
import { useCart, cartSubtotal } from "@/lib/cart";
import { formatINR } from "@/lib/format";
import {configuredShipping,useCheckoutConfig} from "@/lib/checkout-config";
import {useBasketEvidence} from "@/lib/basket-evidence-client";
import {verifyCheckoutCapture} from "@/lib/checkout-payment";
import { COUPONS } from "@/lib/social";
import { useAuth, BACKEND_ON } from "@/lib/auth";
import type { CartItem } from "@/lib/types";

type AddressRow = {
  id: string;
  label: string;
  name: string;
  phone: string;
  line1: string;
  line2: string | null;
  city: string;
  state: string | null;
  pincode: string;
  isDefault: boolean;
};

const formSchema = z.object({
  customerName: z.string().trim().min(2, "Please enter your full name"),
  phone: z
    .string()
    .trim()
    .regex(/^[6-9]\d{9}$/, "Enter a valid 10-digit Indian mobile number"),
  email: z.string().trim().email("Enter a valid email").optional().or(z.literal("")),
  address: z.string().trim().min(10, "Please enter your full address"),
  city: z.string().trim().min(2, "Please enter your city"),
  pincode: z.string().trim().regex(/^[1-9]\d{5}$/, "Enter a valid 6-digit PIN code"),
  notes: z.string().trim().max(500).optional().or(z.literal("")),
  paymentMethod: z.enum(["cod", "upi", "razorpay"]),
  saveAddress: z.boolean().optional(),
});

type FormValues = z.infer<typeof formSchema>;

type PromotionQuote={fingerprint:string;subtotal:number;shipping:number;total:number;promotionDiscount:number;couponDiscount:number;allowCoupon:boolean;offers:{name:string;discount:number}[];lines:{unitPrice:number;qty:number}[]};
type PlacedOrder = {
  orderNo: string;
  total: number;
  itemCount: number;
  phone: string;
  expectedDelivery?: string;
  invoiceNo?: string | null;
  orderId?: string;
  paymentPending?: boolean;
};

// Gateway order response: "simulation" when the server runs without
// Razorpay keys (dev), "razorpay" for the live checkout modal.
type GatewayOrder = {
  mode?: "razorpay" | "simulation";
  gatewayOrderId?: string;
  keyId?: string;
  amountPaise?: number;
  currency?: string;
  orderNo?: string;
  error?: string;
};

// Dev payment simulator state (drives the real payment state machine).
type SimPayment = {
  orderId: string;
  orderNo: string;
  total: number;
  itemCount: number;
  phone: string;
  expectedDelivery?: string;
  gatewayOrderId?: string;
  amountPaise?: number;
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
  supportPhone="",
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  supportPhone?:string;
}) {
  const items = useCart((s) => s.items);
  const clear = useCart((s) => s.clear);
  const user = useAuth((s) => s.user);
  const [submitting, setSubmitting] = React.useState(false);
  const submissionLock=React.useRef(false),[submitError,setSubmitError]=React.useState("");
  const evidence=useBasketEvidence(open,items);
  const checkoutAttempt = React.useRef<{payload:string;key:string}|null>(null);
  const [placed, setPlaced] = React.useState<PlacedOrder | null>(null);
  const [couponInput, setCouponInput] = React.useState("");
  const [quotedCoupon, setCoupon] = React.useState<
    (typeof COUPONS)[keyof typeof COUPONS] | null
  >(null);
  const [couponMsg, setCouponMsg] = React.useState("");
  const [quotedScope,setQuotedScope]=React.useState("");
  const quoteSequence=React.useRef(0);
  const [checkingCoupon,setCheckingCoupon]=React.useState(false);
  const hasBundle=items.some(i=>i.productId.startsWith("bundle:"));
  const basketScope=JSON.stringify([user?.email??"",items.map(i=>[i.productId,i.packId,i.qty,i.unitPrice])]);
  const coupon=quotedScope===basketScope&&!hasBundle?quotedCoupon:null;
  const [addresses, setAddresses] = React.useState<AddressRow[]>([]);
  const [saveAddress, setSaveAddress] = React.useState(true);
  const [sim, setSim] = React.useState<SimPayment | null>(null);
  const [simFailed, setSimFailed] = React.useState(false);
  const [simBusy, setSimBusy] = React.useState(false);

  const {config,error:configError}=useCheckoutConfig(open);
  const [quote,setQuote]=React.useState<{scope:string;code:string;data:PromotionQuote}|null>(null);
  const [quoteError,setQuoteError]=React.useState("");const [refreshQuote,setRefreshQuote]=React.useState(0);
  const requiresQuote=BACKEND_ON&&!hasBundle&&items.length>0;
  const activeQuote=requiresQuote&&quote?.scope===basketScope&&quote.code===(coupon?.code??"")?quote.data:null;
  React.useEffect(()=>{if(!open||!requiresQuote||placed||sim)return;const controller=new AbortController();const code=coupon?.code??"";setQuoteError("");
    fetch("/api/store/promotion-quote",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({code,items:items.map(i=>({productId:i.productId,packId:i.packId,qty:i.qty}))}),signal:controller.signal}).then(async r=>{const data=await r.json();if(!r.ok)throw Error(data.error??"Price quotation unavailable");if(!controller.signal.aborted)setQuote({scope:basketScope,code,data});}).catch(e=>{if(!controller.signal.aborted){setQuote(null);setQuoteError((e as Error).message);}});return()=>controller.abort();
  },[open,requiresQuote,basketScope,coupon?.code,items,placed,sim,refreshQuote]);
  const subtotal = activeQuote?.subtotal??cartSubtotal(items);
  const shipping = activeQuote?.shipping??(config?configuredShipping(subtotal,config):0);
  const localCouponDiscount = coupon
    ? coupon.kind === "flat"
      ? Math.min(coupon.value, subtotal)
      : Math.round(Math.round(subtotal*100)*coupon.value/100)/100
    : 0;
  const couponDiscount=activeQuote?.couponDiscount??localCouponDiscount;
  const promotionDiscount=activeQuote?.promotionDiscount??0;
  const discount=couponDiscount+promotionDiscount;
  const total = activeQuote?.total??(Math.round(subtotal*100)+Math.round(shipping*100)-Math.round(discount*100))/100;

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

  const pin=form.watch("pincode")??"";
  const [pinRetry,setPinRetry]=React.useState(0);
  const [pinResult,setPinResult]=React.useState<{pin:string;state:"available"|"unavailable"|"error"}|null>(null);
  React.useEffect(()=>{setPinResult(null);if(!open||!BACKEND_ON||!(/^[1-9]\d{5}$/.test(pin)))return;const controller=new AbortController();const timer=window.setTimeout(()=>{fetch("/api/store/delivery-check?pin="+encodeURIComponent(pin),{signal:controller.signal,cache:"no-store"}).then(async r=>{if(!r.ok)throw Error();const d=await r.json();if(!controller.signal.aborted)setPinResult({pin,state:d.serviceable?"available":"unavailable"});}).catch(()=>{if(!controller.signal.aborted)setPinResult({pin,state:"error"});});},250);return()=>{window.clearTimeout(timer);controller.abort();};},[open,pin,pinRetry]);
  const pinState=pinResult?.pin===pin?pinResult.state:null;
  const deliveryValues=form.watch();const deliveryComplete=formSchema.safeParse(deliveryValues).success&&(!BACKEND_ON||pinState==="available");const checkoutStage=evidence.blocked||!config||requiresQuote&&!activeQuote?1:deliveryComplete?3:2;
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
        saveAddress: true,
      });
    }
  }, [user?.email]);

  // Load saved addresses for one-tap selection (server mode, logged in).
  React.useEffect(() => {
    setAddresses([]);if(!BACKEND_ON||!user||!open)return;let alive=true;
    fetch("/api/account/addresses",{cache:"no-store"}).then(async r=>{if(!r.ok)throw Error();return r.json();}).then(d=>{if(alive)setAddresses(d.addresses??[]);}).catch(()=>{});return()=>{alive=false;};
  }, [user,open]);

  const applyAddress = (a: AddressRow) => {
    form.setValue("customerName", a.name, { shouldValidate: true });
    form.setValue("phone", a.phone, { shouldValidate: true });
    form.setValue("address", `${a.line1}${a.line2 ? `, ${a.line2}` : ""}`, {
      shouldValidate: true,
    });
    form.setValue("city", a.city, { shouldValidate: true });
    form.setValue("pincode", a.pincode, { shouldValidate: true });
    toast.info(`${a.label} address applied`);
  };

  const applyCoupon = async () => {
    const code = couponInput.trim().toUpperCase();
    if (!code||hasBundle||checkingCoupon) return;
    const seq=++quoteSequence.current,scope=basketScope;
    setCoupon(null);setCouponMsg("");setCheckingCoupon(true);
    if (BACKEND_ON) {
      // server mode: validate against the live coupon table
      try {
        const res = await fetch("/api/store/promotion-quote",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({code,items:items.map(i=>({productId:i.productId,packId:i.packId,qty:i.qty}))})});
        const data = await res.json();
        if(seq!==quoteSequence.current)return;
        if (res.ok&&data.fingerprint) {
          setQuote({scope,code,data});setQuoteError("");setQuotedScope(scope);
          setCoupon({ code, kind: "flat", value: data.couponDiscount, minSubtotal: 0, label: code });
          setCouponMsg(`${code} applied — you save ${formatINR(data.couponDiscount)}.`);
          toast.success(`Coupon ${code} applied!`);
        } else {
          setCoupon(null);
          setCouponMsg(data.error ?? "That code is not valid.");
        }
      } catch {
        if(seq===quoteSequence.current)setCouponMsg("Could not check the code right now.");
      }finally{if(seq===quoteSequence.current)setCheckingCoupon(false);}
      return;
    }
    setCheckingCoupon(false);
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
    setQuotedScope(scope);setCoupon(found);
    setCouponMsg(`${code} applied — ${found.label.toLowerCase()}.`);
    toast.success(`Coupon ${code} applied!`);
  };

  const resetAll = () => {
    checkoutAttempt.current = null;
    quoteSequence.current++;setCheckingCoupon(false);setCoupon(null);setCouponMsg("");setCouponInput("");
    setPlaced(null);
    setSim(null);
    setSimFailed(false);
    form.reset();
  };

  // Dev payment simulator: runs the real payment state machine through
  // /api/dev/simulate-payment, then mirrors the live handler's flow.
  const runSimulation = async (outcome: "success" | "failure") => {
    if (!sim?.gatewayOrderId) return;
    setSimBusy(true);
    try {
      const res = await fetch("/api/dev/simulate-payment", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ gatewayOrderId: sim.gatewayOrderId, outcome }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        toast.error(data.error ?? "The simulation failed");
        return;
      }
      if (outcome === "success") {
        toast.success("Payment received — order confirmed!");
        setSim(null);
        setPlaced({
          orderNo: sim.orderNo,
          total: sim.total,
          itemCount: sim.itemCount,
          phone: sim.phone,
          expectedDelivery: sim.expectedDelivery,
          orderId: sim.orderId,
        });
        clear();
        setCoupon(null);
        setCouponInput("");
        setCouponMsg("");
        toast.success("Order placed!");
        submissionLock.current=false;setSubmitting(false);
      } else {
        toast.error("Payment failed — the order is saved and awaiting payment");
        setSimFailed(true);
      }
    } catch {
      toast.error("The simulation could not reach the server");
    } finally {
      setSimBusy(false);
    }
  };

  // Retry after a (simulated) failure: request a fresh gateway order for the
  // same pending order and re-open the same flow.
  const retrySimPayment = async () => {
    if (!sim) return;
    setSimBusy(true);
    try {
      const rz = await fetch("/api/payments/razorpay?action=order", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ orderId: sim.orderId }),
      });
      const rzData = (await rz.json()) as GatewayOrder;
      if (rz.ok && rzData.gatewayOrderId && rzData.mode === "simulation") {
        setSim({ ...sim, gatewayOrderId: rzData.gatewayOrderId, amountPaise: rzData.amountPaise });
        setSimFailed(false);
      } else if (rz.ok && rzData.mode === "razorpay") {
        toast.info("Live gateway keys are configured — retry from My Account → Orders");
      } else {
        toast.error(rzData.error ?? "Could not restart the payment");
      }
    } catch {
      toast.error("Could not restart the payment");
    } finally {
      setSimBusy(false);
    }
  };

  const onSubmit = async (values: FormValues) => {
    if(submissionLock.current)return;
    setSubmitError("");
    if(BACKEND_ON&&(evidence.blocked||pinState!=="available")){setSubmitError("Review current basket availability and delivery PIN before ordering.");return;}
    if (BACKEND_ON && !user) { toast.error("Please sign in and verify your email before checkout"); return; }
    if(checkingCoupon){toast.info("Finish checking the coupon first");return;}
    if(requiresQuote&&!activeQuote){toast.info("Review the current price quotation first");return;}
    if(quotedCoupon&&!coupon&&!hasBundle){setCoupon(null);setCouponMsg("Basket changed — apply the coupon again.");toast.info("Basket changed. Review your discount before placing the order.");return;}
    if (items.length === 0) {
      toast.error("Your basket is empty");
      return;
    }
    submissionLock.current=true;setSubmitting(true);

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
      submissionLock.current=false;setSubmitting(false);
    };

    // Server mode: the order is written to the database (prices recomputed
    // server-side, stock validated and reserved) and lands in the admin
    // dashboard instantly.
    if (BACKEND_ON) {
      try {
        const payload = JSON.stringify({
            customerName: values.customerName,
            phone: values.phone,
            email: values.email || "",
            address: values.address,
            city: values.city,
            pincode: values.pincode,
            notes: values.notes || "",
            paymentMethod: values.paymentMethod,
            expectedShipping:shipping,
            couponCode: coupon?.code ?? "",
            ...(coupon?{expectedCouponDiscount:couponDiscount}:{}),
            ...(activeQuote?{expectedPromotionQuote:activeQuote.fingerprint}:{}),
            items: items.map((i) => ({
              productId: i.productId,
              packId: i.packId,
              expectedUnitPrice:activeQuote?.lines[items.indexOf(i)]?.unitPrice??i.unitPrice,
              qty: i.qty,
            })),
          });
        if (!checkoutAttempt.current || checkoutAttempt.current.payload !== payload) checkoutAttempt.current={payload,key:crypto.randomUUID()};
        const res = await fetch("/api/orders",{method:"POST",headers:{"content-type":"application/json","idempotency-key":checkoutAttempt.current.key,...visitHeader()},body:payload});
        const data = await res.json().catch(() => ({}));
        if (!res.ok) {
          submissionLock.current=false;setSubmitting(false);
          if(coupon){setCoupon(null);setCouponMsg("Review and apply your coupon again before retrying.");}
          setQuote(null);setRefreshQuote(v=>v+1);
          setSubmitError(data.error??"Could not place the order. Review your details.");evidence.refresh();toast.error(data.error ?? "Could not place the order — please try again");
          return;
        }

        // save the address for next time (logged-in buyers)
        if (user && saveAddress && data.ok) {
          fetch("/api/account/addresses", {
            method: "POST",
            headers: { "content-type": "application/json" },
            body: JSON.stringify({
              label: "Home",
              name: values.customerName,
              phone: values.phone,
              line1: values.address,
              city: values.city,
              pincode: values.pincode,
              isDefault: addresses.length === 0,
            }),
          }).catch(() => {});
        }

        // An order reference is not evidence of a captured payment.
        // Any ambiguous result is shown as pending reconciliation, never COD or paid.
        let paymentPending=values.paymentMethod==="razorpay";
        if(paymentPending&&data.status==="placed")paymentPending=false;
        if(paymentPending&&data.orderId&&["payment_pending","payment_failed"].includes(data.status)){
          try {
            const rz=await fetch("/api/payments/razorpay?action=order",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({orderId:data.orderId})});
            const rzData=(await rz.json()) as GatewayOrder;
            if(rz.ok&&rzData.gatewayOrderId&&rzData.mode==="simulation"){
              setSim({orderId:data.orderId,orderNo:data.orderNo,total:data.total,itemCount:data.itemCount??items.reduce((n,i)=>n+i.qty,0),phone:values.phone,expectedDelivery:data.expectedDelivery,gatewayOrderId:rzData.gatewayOrderId,amountPaise:rzData.amountPaise});
              setSimFailed(false);submissionLock.current=false;setSubmitting(false);return;
            }
            if(rz.ok&&rzData.mode==="razorpay"&&rzData.gatewayOrderId&&rzData.keyId&&rzData.amountPaise){
              type Constructor=new(o:Record<string,unknown>)=>{open:()=>void};
              const getGateway=()=>(window as unknown as {Razorpay?:Constructor}).Razorpay;
              if(!getGateway())await new Promise<void>(resolve=>{
                const script=document.createElement("script");script.src="https://checkout.razorpay.com/v1/checkout.js";
                const finish=()=>{window.clearTimeout(timeout);script.onload=null;script.onerror=null;resolve();};
                const timeout=window.setTimeout(()=>{script.remove();finish();},15000);
                script.onload=finish;script.onerror=finish;document.body.appendChild(script);
              });
              const RazorpayCtor=getGateway();
              if(RazorpayCtor){
                paymentPending=!(await new Promise<boolean>(resolve=>{
                  let verifying=false,settled=false;
                  const finish=(verified:boolean)=>{if(!settled){settled=true;resolve(verified);}};
                  const rzp=new RazorpayCtor({
                    key:rzData.keyId,order_id:rzData.gatewayOrderId,amount:rzData.amountPaise,currency:"INR",name:"Dhara Naturals",description:`Order ${data.orderNo}`,
                    prefill:{name:values.customerName,contact:values.phone,email:values.email||undefined},theme:{color:"#2f5233"},
                    modal:{ondismiss:()=>{if(!verifying)finish(false);}},
                    handler:async(response:Record<string,string>)=>{
                      if(settled||verifying)return;verifying=true;
                      const controller=new AbortController(),timer=window.setTimeout(()=>controller.abort(),20000);
                      try{finish(await verifyCheckoutCapture(response,fetch,controller.signal));}finally{window.clearTimeout(timer);}
                    },
                  });
                  rzp.open();
                }));
              }
            }
          } catch { /* The stored order remains the source of truth. */ }
        }

        if(!paymentPending&&values.paymentMethod==="cod")trackConfirmedOrder(data.orderId,data.total);
        setPlaced({
          orderNo: data.orderNo,
          total: data.total,
          itemCount: items.reduce((s, i) => s + i.qty, 0),
          phone: values.phone,
          expectedDelivery: data.expectedDelivery,
          orderId: data.orderId,
          paymentPending,
        });
        clear();
        setCoupon(null);
        setCouponInput("");
        setCouponMsg("");
        if(paymentPending)toast.info("Order saved; payment not yet confirmed. Check My Account before paying again.");else toast.success(values.paymentMethod==="razorpay"?"Payment received — order confirmed!":"Order placed!");
        submissionLock.current=false;setSubmitting(false);
        return;
      } catch {
        submissionLock.current=false;setSubmitting(false);
        setSubmitError("Connection interrupted. Retry with the same order details, or check My Account if the result is uncertain.");toast.error("Server unreachable — please try again");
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
    if(!nextOpen&&submitting)return;
    if(!nextOpen){quoteSequence.current++;setCheckingCoupon(false);setCoupon(null);setCouponMsg("");setCouponInput("");}
    if(!nextOpen&&sim){clear();setCoupon(null);setCouponInput("");setCouponMsg("");toast.info("Order saved; check its payment status in My Account before paying again.");}
    if (!nextOpen && (placed || sim)) resetAll();
    onOpenChange(nextOpen);
  };

  return (
    <Dialog open={open} onOpenChange={handleClose}>
      <DialogContent className="max-h-[94dvh] overflow-y-auto overscroll-contain rounded-2xl sm:max-w-2xl">
        {placed ? (
          <div className="flex flex-col items-center gap-3 py-6 text-center">
            <div className={"flex h-16 w-16 items-center justify-center rounded-full "+(placed.paymentPending?"bg-amber-100 text-amber-900":"bg-gradient-to-br from-gold to-gold-dark shadow-lg")}>
              {placed.paymentPending?<Clock className="h-7 w-7" aria-hidden="true"/>:<PartyPopper className="h-7 w-7 text-espresso-deep" aria-hidden="true" />}
            </div>
            <DialogHeader className="items-center space-y-1.5">
              <DialogTitle className="font-display text-2xl text-forest">
                {placed.paymentPending?"Order saved — payment not confirmed":"Thank you!"}
              </DialogTitle>
              <DialogDescription>
                {placed.paymentPending?<>Your order reference is saved. Payment may be pending or require reconciliation. Check My Account before paying again; do not create a duplicate order. If money was debited, contact support with this reference.</>:<>Your order has been received. We will call{" "}<span className="font-semibold text-forest">+91 {placed.phone}</span>{" "}to confirm delivery.</>}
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
              {!placed.paymentPending&&placed.expectedDelivery && (
                <div className="flex items-center justify-between text-sm">
                  <span className="font-medium text-muted-foreground">Expected delivery</span>
                  <span className="font-semibold text-forest">
                    {new Date(placed.expectedDelivery).toLocaleDateString("en-IN",{timeZone:"Asia/Kolkata",day:"numeric",month:"long",year:"numeric"})}
                  </span>
                </div>
              )}
              <Separator />
              <div className="flex items-center justify-between">
                <span className="font-semibold text-forest">Order amount</span>
                <span className="font-display text-lg font-semibold tabular-nums text-forest">
                  {formatINR(placed.total)}
                </span>
              </div>
            </div>
            <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
              <PackageCheck className="h-4 w-4 text-leaf-dark" aria-hidden="true" />
              {BACKEND_ON && user
                ? placed.paymentPending?"Payment status is updated from verified gateway evidence.":"Track it any time from My Account — Orders."
                : "Keep your order number handy for delivery updates."}
            </p>
            {BACKEND_ON && user && (
              <Button asChild variant="outline" className="w-full rounded-full border-leaf/40 text-leaf-dark">
                <a href="/account?tab=orders">{placed.paymentPending?"Check order & payment status":"Track this order"}</a>
              </Button>
            )}
            {supportPhone&&<Button
              asChild
              variant="outline"
              className="mt-1 w-full rounded-full border-leaf/40 text-leaf-dark hover:bg-secondary"
            >
              <a href={"tel:"+supportPhone.replace(/[^+\d]/g,"")}>
                <Phone className="h-4 w-4" aria-hidden="true" />
                Call us about this order
              </a>
            </Button>}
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

            {!sim&&<ol aria-label="Checkout stages" className="grid grid-cols-3 gap-2 text-xs font-semibold">{["Basket review","Delivery details","Payment & confirm"].map((label,i)=><li key={label} aria-current={checkoutStage===i+1?"step":undefined} className={"rounded-lg border p-2 text-forest "+(checkoutStage===i+1?"bg-accent border-primary":"bg-card")}>{i+1} · {label}</li>)}</ol>}
            {!sim&&evidence.blocked&&items.length>0&&<div role="status" className="rounded-lg border p-3 text-sm">{evidence.error?"Basket verification unavailable":!evidence.ready?"Checking current basket…":"Basket price or stock has changed. Return to the basket and review the changes."}<Button type="button" variant="outline" size="sm" className="ml-2" onClick={()=>{handleClose(false);useCart.getState().setCartOpen(true);}}>Review basket</Button></div>}
            {sim && (
              <div className="rounded-xl border-2 border-amber-400/70 bg-amber-50 p-4">
                <div className="flex items-center justify-between gap-2">
                  <p className="flex items-center gap-2 text-sm font-bold text-amber-900">
                    <FlaskConical className="h-4 w-4" aria-hidden="true" />
                    Dev payment simulator
                  </p>
                  <span className="rounded-full bg-amber-400 px-2.5 py-0.5 text-[0.6rem] font-black uppercase tracking-[0.18em] text-amber-950">
                    Simulation
                  </span>
                </div>
                <p className="mt-1.5 text-[0.7rem] leading-relaxed text-amber-900/80">
                  Razorpay keys are not configured in this environment. The order was created in
                  payment_pending; this dev tool drives the real payment state machine without the
                  gateway.
                </p>
                <div className="mt-2.5 flex items-center justify-between rounded-lg border border-amber-300 bg-white/70 px-3 py-2 text-xs text-amber-900">
                  <span className="font-mono">{sim.orderNo}</span>
                  <span className="font-bold tabular-nums">{formatINR(sim.total)}</span>
                </div>
                {!simFailed ? (
                  <div className="mt-3 flex flex-col gap-2 sm:flex-row">
                    <Button
                      type="button"
                      className="flex-1 rounded-full bg-leaf-dark text-cream"
                      disabled={simBusy}
                      onClick={() => void runSimulation("success")}
                    >
                      {simBusy ? "Running…" : "Pay now (simulate success)"}
                    </Button>
                    <Button
                      type="button"
                      variant="outline"
                      className="flex-1 rounded-full border-destructive/30 text-destructive hover:bg-destructive/10"
                      disabled={simBusy}
                      onClick={() => void runSimulation("failure")}
                    >
                      Simulate failure
                    </Button>
                  </div>
                ) : (
                  <div className="mt-3 space-y-2.5">
                    <p className="rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-xs font-semibold text-destructive">
                      Payment failed — order {sim.orderNo} is saved and awaiting payment.
                    </p>
                    <div className="flex flex-col gap-2 sm:flex-row">
                      <Button
                        type="button"
                        className="flex-1 rounded-full bg-primary text-primary-foreground"
                        disabled={simBusy}
                        onClick={() => void retrySimPayment()}
                      >
                        {simBusy ? "Restarting…" : "Retry payment"}
                      </Button>
                      <Button
                        type="button"
                        variant="ghost"
                        className="flex-1 rounded-full text-muted-foreground"
                        disabled={simBusy}
                        onClick={() => {
                          setSim(null);
                          setSimFailed(false);
                        }}
                      >
                        Keep order, pay later
                      </Button>
                    </div>
                    <p className="text-[0.65rem] text-amber-900/70">
                      You can also retry later from My Account → Orders.
                    </p>
                  </div>
                )}
              </div>
            )}

            {!sim && items.length > 0 && (
              <ul className="space-y-2 rounded-xl border border-border/70 bg-card p-4 text-sm">
                {items.map((i,index) => (
                  <li key={i.key} className="flex justify-between gap-2 text-muted-foreground">
                    <span className="truncate">
                      <span className="font-semibold text-forest">{i.name}</span>{" "}
                      · {i.packLabel} × {i.qty}
                    </span>
                    <span className="shrink-0 tabular-nums">
                      {formatINR((activeQuote?.lines[index]?.unitPrice??i.unitPrice) * i.qty)}
                    </span>
                  </li>
                ))}
                <Separator />
                <li className="flex justify-between text-muted-foreground">
                  <span>Merchandise subtotal</span><span>{formatINR(subtotal)}</span>
                </li><li className="flex justify-between text-muted-foreground"><span>Delivery</span>
                  <span className="tabular-nums">
                    {!config?"Pending":shipping === 0 ? "Free" : formatINR(shipping)}
                  </span>
                </li>
                {activeQuote?.offers.map((offer,index)=><li key={index} className="flex justify-between gap-2 font-semibold text-leaf-dark"><span>{offer.name}</span><span className="tabular-nums">−{formatINR(offer.discount)}</span></li>)}
                {couponDiscount > 0 && (
                  <li className="flex justify-between font-semibold text-coral">
                    <span>Coupon {coupon?.code}</span>
                    <span className="tabular-nums">
                      −{formatINR(couponDiscount)}
                    </span>
                  </li>
                )}
                <li className="flex justify-between font-semibold text-forest">
                  <span>{config&&(!requiresQuote||activeQuote)?"Order total":"Estimated total"}</span>
                  <span className="tabular-nums">{formatINR(total)}</span>
                </li>
                <li className="text-[0.6rem] text-muted-foreground">
                  Prices include GST. {config?`Delivery ${formatINR(config.shippingFee)} below ${formatINR(config.freeShippingThreshold)} — free above.`:"Delivery calculated at checkout."}
                </li>
              </ul>
            )}

            {!sim&&requiresQuote&&(!activeQuote||quoteError)&&<div role="status" className="rounded border p-2 text-xs">{quoteError||"Checking current prices and offers…"}{quoteError&&<Button type="button" size="sm" variant="outline" onClick={()=>{setQuote(null);setRefreshQuote(v=>v+1);}}>Refresh quotation</Button>}</div>}
            {!sim&&activeQuote&&!activeQuote.allowCoupon&&<p className="text-xs text-muted-foreground">The active offer cannot be combined with a coupon.</p>}
            {!sim&&hasBundle&&<p className="rounded border bg-secondary/30 p-3 text-xs text-muted-foreground">Bundle pricing includes its own discount. Additional coupon codes do not apply.</p>}
            {!sim && items.length > 0 && !hasBundle && (
              <div className="rounded-xl border border-border/70 bg-secondary/30 p-3">
                <div className="flex gap-2">
                  <div className="relative flex-1">
                    <TicketPercent
                      className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gold-dark"
                      aria-hidden="true"
                    />
                    <Input
                      value={couponInput}
                      onChange={(e) => {quoteSequence.current++;setCheckingCoupon(false);setCoupon(null);setCouponMsg("");setCouponInput(e.target.value.toUpperCase());}}
                      placeholder="Coupon code"
                      className="h-9 rounded-full pl-9 text-[0.78rem] uppercase"
                      aria-label="Coupon code"
                    />
                  </div>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={applyCoupon}
                    disabled={checkingCoupon||!couponInput.trim()||activeQuote?.allowCoupon===false}
                    className="h-9 rounded-full border-gold/50 font-bold text-gold-dark hover:bg-accent/40"
                  >
                    {checkingCoupon?"Checking…":"Apply"}
                  </Button>
                </div>
                {coupon&&<button type="button" className="mt-2 text-sm font-semibold underline underline-offset-4 text-leaf-dark" onClick={()=>{quoteSequence.current++;setCoupon(null);setCouponInput("");setCouponMsg("");setCheckingCoupon(false);setQuote(null);}}>Remove coupon</button>}
                {(couponMsg||quotedCoupon&&!coupon) && (
                  <p
                    className={`mt-1.5 text-[0.66rem] font-semibold ${
                      coupon ? "text-leaf-dark" : "text-destructive"
                    }`}
                  >
                    {quotedCoupon&&!coupon?"Basket changed — apply the coupon again.":couponMsg}
                  </p>
                )}
              </div>
            )}

            {!sim && (
              <Form {...form}>
              <form
                onSubmit={form.handleSubmit(onSubmit)}
                className="space-y-4"
                noValidate
              >
                <h3 className="border-t border-border pt-4 font-display text-lg font-semibold text-forest">Delivery details</h3>
                {/* saved addresses (server mode, logged in) */}
                {BACKEND_ON && user && addresses.length > 0 && (
                  <div>
                    <p className="mb-1.5 flex items-center gap-1.5 text-[0.7rem] font-bold uppercase tracking-wide text-forest/70">
                      <MapPin className="h-3.5 w-3.5" aria-hidden="true" /> Saved addresses
                    </p>
                    <div className="flex flex-wrap gap-2">
                      {addresses.map((a) => (
                        <button
                          key={a.id}
                          type="button"
                          onClick={() => applyAddress(a)}
                          className="rounded-full border border-border bg-card px-3 py-1.5 text-left text-[0.72rem] leading-tight text-forest/85 transition hover:border-leaf-dark hover:bg-secondary/50"
                        >
                          <span className="font-bold">{a.label}{a.isDefault ? " ·" : ""}</span>{" "}
                          {a.city} — {a.pincode}
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                <div className="grid grid-cols-2 gap-3">
                  <FormField
                    control={form.control}
                    name="customerName"
                    render={({ field }) => (
                      <FormItem className="col-span-2 sm:col-span-1">
                        <FormLabel>Full name *</FormLabel>
                        <FormControl>
                          <Input autoComplete="name" maxLength={80} placeholder="Sita Devi" {...field} />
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
                            inputMode="tel" autoComplete="tel-national" maxLength={10}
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
                          type="email" autoComplete="email"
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
                          rows={2} autoComplete="street-address" maxLength={300}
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
                          <Input autoComplete="address-level2" maxLength={60} placeholder="Bengaluru" {...field} />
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
                            inputMode="numeric" autoComplete="postal-code" maxLength={6}
                            placeholder="560001"
                            {...field}
                          />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                </div>

                {BACKEND_ON&&/^[1-9]\d{5}$/.test(pin)&&<p role="status" className={"text-sm "+(pinState==="unavailable"||pinState==="error"?"text-destructive":"text-leaf-dark")}>{pinState==="available"?"PIN code eligible under our delivery policy; courier coverage confirmed before dispatch.":pinState==="unavailable"?"Delivery is not available for this PIN code":pinState==="error"?"Delivery check unavailable. Please retry.":"Checking delivery availability…"}</p>}
                {BACKEND_ON&&pinState==="error"&&<Button type="button" variant="outline" className="min-h-11" onClick={()=>{setPinResult(null);setPinRetry(v=>v+1);}}>Retry delivery check</Button>}
                {BACKEND_ON&&user&&<label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={saveAddress} onChange={e=>setSaveAddress(e.target.checked)} className="size-4 accent-primary"/>Save delivery address for next time</label>}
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

                <h3 className="border-t border-border pt-4 font-display text-lg font-semibold text-forest">Payment &amp; confirmation</h3>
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
                          className="grid grid-cols-1 gap-3 sm:grid-cols-2"
                        >
                          {config?.codEnabled&&<label className="flex cursor-pointer items-start gap-2.5 rounded-xl border border-border bg-card p-3 transition-colors has-[button[data-state=checked]]:border-leaf-dark has-[button[data-state=checked]]:bg-secondary/50">
                            <RadioGroupItem value="cod" disabled={!config?.codEnabled} className="mt-0.5" />
                            <span className="flex flex-col gap-0.5">
                              <span className="flex items-center gap-1.5 text-sm font-semibold text-forest">
                                <Banknote className="h-4 w-4" aria-hidden="true" />
                                Cash on delivery
                              </span>
                              <span className="text-[0.68rem] text-muted-foreground">
                                {config?.codEnabled?"Pay when the harvest arrives":"Cash on delivery unavailable"}
                              </span>
                            </span>
                          </label>}
                          <label className="flex cursor-pointer items-start gap-2.5 rounded-xl border border-border bg-card p-3 transition-colors has-[button[data-state=checked]]:border-leaf-dark has-[button[data-state=checked]]:bg-secondary/50">
                            <RadioGroupItem value="upi" disabled={!config} className="mt-0.5" />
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
                          {BACKEND_ON && config && config.onlineMode!=="off" && (
                            <label className="col-span-2 flex cursor-pointer items-start gap-2.5 rounded-xl border border-border bg-card p-3 transition-colors has-[button[data-state=checked]]:border-leaf-dark has-[button[data-state=checked]]:bg-secondary/50">
                              <RadioGroupItem value="razorpay" className="mt-0.5" />
                              <span className="flex flex-col gap-0.5">
                                <span className="flex items-center gap-1.5 text-sm font-semibold text-forest">
                                  <CreditCard className="h-4 w-4" aria-hidden="true" />
                                  Pay online now
                                </span>
                                <span className="text-[0.68rem] text-muted-foreground">
                                  {config.onlineMode==="razorpay"
                                    ? "Cards, UPI, net banking — secured by Razorpay"
                                    : "Cards, UPI, net banking — Razorpay (dev simulation)"}
                                </span>
                              </span>
                            </label>
                          )}
                        </RadioGroup>
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />

                {!config&&<p role="status" className="text-sm">{configError?"Checkout configuration unavailable. Close and reopen checkout to retry.":"Loading delivery and payment options…"}</p>}
                {submitError&&<p role="alert" className="rounded-lg border border-destructive/30 p-3 text-sm text-destructive">{submitError}</p>}
                <Button
                  type="submit"
                  disabled={submitting || (BACKEND_ON&&(evidence.blocked||pinState!=="available")) || checkingCoupon || (requiresQuote&&!activeQuote) || items.length === 0 || !config || (form.watch("paymentMethod")==="cod"&&!config.codEnabled)||(form.watch("paymentMethod")==="razorpay"&&config.onlineMode==="off")}
                  className="btn-sheen h-11 w-full rounded-full bg-primary text-primary-foreground shadow-[0_10px_24px_-8px_rgba(46,91,60,0.55),inset_0_-2px_0_rgba(0,0,0,0.22)] transition-all hover:-translate-y-0.5 hover:bg-leaf-dark hover:shadow-[0_14px_30px_-8px_rgba(46,91,60,0.65),inset_0_-2px_0_rgba(0,0,0,0.22)] active:translate-y-0 text-[0.95rem] font-bold disabled:opacity-50 disabled:hover:translate-y-0 disabled:hover:shadow-none"
                >
                  {submitting && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
                  {submitting ? "Placing order…" : config?`Place order · ${formatINR(total)}`:"Loading checkout…"}
                </Button>
                <p className="text-center text-[0.68rem] text-muted-foreground">
                  By placing the order you agree to be contacted about delivery.
                </p>
              </form>
            </Form>
            )}
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}
