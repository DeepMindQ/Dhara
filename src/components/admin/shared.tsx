"use client";

// Shared admin UI primitives: status badges, money/date formats, list
// toolbar (search + filters + pagination), loading and empty states.
import * as React from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { ChevronLeft, ChevronRight, Loader2 } from "lucide-react";

export const rupees = (n: number) => `₹${(n ?? 0).toLocaleString("en-IN")}`;

export const fmtDate = (s: string | Date) =>
  new Date(s).toLocaleString("en-IN", {
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  });

export const fmtDay = (s: string | Date) =>
  new Date(s).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });

export const STATUS_LABEL: Record<string, string> = {
  pending_fulfilment: "Pending fulfilment",
  open_queue: "All open items",
  unreconciled: "Captured, unreconciled",
  payment_pending: "Payment pending",
  placed: "Placed",
  confirmed: "Confirmed",
  processing: "Packing",
  ready: "Ready",
  shipped: "Shipped",
  out_for_delivery: "Out for delivery",
  delivered: "Delivered",
  payment_failed: "Payment failed",
  cancelled: "Cancelled",
  delivery_failed: "Delivery failed",
  returned_to_origin: "RTO",
  partially_delivered: "Partial",
  returned: "Returned",
  pending: "Pending",
  approved: "Approved",
  completed: "Completed",
  failed: "Failed",
  requested: "Requested",
  rejected: "Rejected",
  picked_up: "Picked up",
  open: "Open",
  in_progress: "In progress",
  resolved: "Resolved",
  closed: "Closed",
  success: "Success",
  refunded: "Refunded",
  created: "Created",
};

const TINTS: Record<string, string> = {
  delivered: "bg-leaf/15 text-leaf-dark border-leaf/40",
  completed: "bg-leaf/15 text-leaf-dark border-leaf/40",
  success: "bg-leaf/15 text-leaf-dark border-leaf/40",
  resolved: "bg-leaf/15 text-leaf-dark border-leaf/40",
  returned: "bg-leaf/15 text-leaf-dark border-leaf/40",
  placed: "bg-gold/15 text-gold-dark border-gold/40",
  confirmed: "bg-gold/15 text-gold-dark border-gold/40",
  pending: "bg-gold/15 text-gold-dark border-gold/40",
  requested: "bg-gold/15 text-gold-dark border-gold/40",
  approved: "bg-gold/15 text-gold-dark border-gold/40",
  created: "bg-gold/15 text-gold-dark border-gold/40",
  open: "bg-gold/15 text-gold-dark border-gold/40",
  processing: "bg-sky-teal/15 text-forest border-sky-teal/40",
  in_progress: "bg-sky-teal/15 text-forest border-sky-teal/40",
  ready: "bg-sky-teal/15 text-forest border-sky-teal/40",
  packed: "bg-sky-teal/15 text-forest border-sky-teal/40",
  shipped: "bg-leaf/15 text-leaf-dark border-leaf/40",
  out_for_delivery: "bg-leaf/15 text-leaf-dark border-leaf/40",
  picked_up: "bg-sky-teal/15 text-forest border-sky-teal/40",
  cancelled: "bg-destructive/10 text-destructive border-destructive/30",
  payment_failed: "bg-destructive/10 text-destructive border-destructive/30",
  delivery_failed: "bg-destructive/10 text-destructive border-destructive/30",
  returned_to_origin: "bg-destructive/10 text-destructive border-destructive/30",
  rejected: "bg-destructive/10 text-destructive border-destructive/30",
  failed: "bg-destructive/10 text-destructive border-destructive/30",
  refunded: "bg-espresso/10 text-forest border-espresso/30",
  closed: "bg-espresso/10 text-forest border-espresso/30",
};

export function StatusChip({ status }: { status: string }) {
  return (
    <span
      className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-bold ${
        TINTS[status] ?? "bg-espresso/10 text-forest border-espresso/30"
      }`}
    >
      {STATUS_LABEL[status] ?? status.replace(/_/g, " ")}
    </span>
  );
}

export const api = async <T,>(url: string, init?: RequestInit): Promise<{ ok: boolean; data: T }> => {
  const res = await fetch(url, init);
  const data = (await res.json().catch(() => ({}))) as T;
  return { ok: res.ok, data };
};

/** List toolbar: search + status filter + date range. */
export function Toolbar({
  q,
  setQ,
  placeholder,
  statuses,
  status,
  setStatus,
  from,
  setFrom,
  to,
  setTo,
  extra,
}: {
  q: string;
  setQ: (v: string) => void;
  placeholder: string;
  statuses?: readonly string[];
  status?: string;
  setStatus?: (v: string) => void;
  from?: string;
  setFrom?: (v: string) => void;
  to?: string;
  setTo?: (v: string) => void;
  extra?: React.ReactNode;
}) {
  return (
    <div className="rd15-filter-panel flex flex-wrap items-center gap-2 rounded-lg border bg-card p-3">
      <Input
        value={q}
        onChange={(e) => setQ(e.target.value)}
        placeholder={placeholder}
        className="h-10 w-full sm:max-w-72 rounded-md bg-card text-sm"
        aria-label={placeholder}
      />
      {statuses && setStatus && (
        <Select value={status ?? "all"} onValueChange={setStatus}>
          <SelectTrigger className="h-10 w-40 rounded-md bg-card text-sm" aria-label="Filter by status">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All statuses</SelectItem>
            {statuses.map((s) => (
              <SelectItem key={s} value={s}>
                {STATUS_LABEL[s] ?? s.replace(/_/g, " ")}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      )}
      {setFrom && (
        <Input
          type="date"
          value={from ?? ""}
          onChange={(e) => setFrom(e.target.value)}
          className="h-10 w-36 rounded-md bg-card text-sm"
          aria-label="From date"
        />
      )}
      {setTo && (
        <Input
          type="date"
          value={to ?? ""}
          onChange={(e) => setTo(e.target.value)}
          className="h-10 w-36 rounded-md bg-card text-sm"
          aria-label="To date"
        />
      )}
      {extra}
    </div>
  );
}

export function Pager({
  page,
  pageSize,
  total,
  onPage,
}: {
  page: number;
  pageSize: number;
  total: number;
  onPage: (p: number) => void;
}) {
  const pages = Math.max(1, Math.ceil(total / pageSize));
  if (total === 0) return null;
  return (
    <div className="flex flex-wrap items-center justify-between gap-2 rounded-md border bg-card px-3 py-2 text-xs text-muted-foreground">
      <span>
        {total} row{total === 1 ? "" : "s"} · page {page} of {pages}
      </span>
      <div className="flex gap-1">
        <Button
          size="icon"
          variant="outline"
          className="h-9 w-9 rounded-md"
          disabled={page <= 1}
          onClick={() => onPage(page - 1)}
          aria-label="Previous page"
        >
          <ChevronLeft className="h-3.5 w-3.5" aria-hidden />
        </Button>
        <Button
          size="icon"
          variant="outline"
          className="h-7 w-7 rounded-full"
          disabled={page >= pages}
          onClick={() => onPage(page + 1)}
          aria-label="Next page"
        >
          <ChevronRight className="h-3.5 w-3.5" aria-hidden />
        </Button>
      </div>
    </div>
  );
}

export function Loading() {
  return (
    <div className="flex items-center justify-center gap-2 py-16 text-sm text-muted-foreground">
      <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> Loading…
    </div>
  );
}

export function EmptyRow({ colSpan, text }: { colSpan: number; text: string }) {
  return (
    <tr>
      <td colSpan={colSpan} className="px-4 py-10 text-center text-sm text-muted-foreground">
        {text}
      </td>
    </tr>
  );
}

/** Confirm before destructive or financial actions (Section 8). */
export function useConfirm() {
  return React.useCallback((message: string, action: () => Promise<void> | void) => {
    if (window.confirm(message)) void action();
  }, []);
}
