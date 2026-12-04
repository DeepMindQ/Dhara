"use client";

// Customers (Section 2): searchable profiles with real purchase aggregates,
// block / unblock with audit trail.
import * as React from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Toolbar, Pager, EmptyRow, Loading, api, rupees, fmtDay } from "./shared";
import { Ban, ShieldCheck } from "lucide-react";

type Customer = {
  id: string;
  name: string;
  email: string;
  phone: string | null;
  isActive: boolean;
  isVerified: boolean;
  deleteRequestAt: string | null;
  createdAt: string;
  lastLoginAt: string | null;
  orders: number;
  spent: number;
  lastOrder: string | null;
};

export function CustomersTab() {
  const [rows, setRows] = React.useState<Customer[]>([]);
  const [total, setTotal] = React.useState(0);
  const [q, setQ] = React.useState("");
  const [status, setStatus] = React.useState("all");
  const [page, setPage] = React.useState(1);
  const [loading, setLoading] = React.useState(true);
  const pageSize = 20;

  const load = React.useCallback(async () => {
    setLoading(true);
    const { data } = await api<{ customers: Customer[]; total: number }>(
      `/api/admin/customers?q=${encodeURIComponent(q)}&status=${status}&page=${page}&pageSize=${pageSize}`
    );
    setRows(data.customers ?? []);
    setTotal(data.total ?? 0);
    setLoading(false);
  }, [q, status, page]);

  React.useEffect(() => {
    const t = window.setTimeout(() => void load(), q ? 300 : 0);
    return () => window.clearTimeout(t);
  }, [load, q]);

  const toggle = async (c: Customer) => {
    const verb = c.isActive ? "block" : "unblock";
    if (!window.confirm(`${verb === "block" ? "Block" : "Unblock"} ${c.name}?`)) return;
    const { ok, data } = await api<{ error?: string }>("/api/admin/customers", {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ id: c.id, isActive: !c.isActive }),
    });
    if (ok) {
      toast.success(`${c.name} ${verb === "block" ? "blocked — sessions die on next request" : "unblocked"}`);
      void load();
    } else toast.error(data.error ?? "Failed");
  };

  return (
    <div className="space-y-3">
      <Toolbar
        q={q}
        setQ={setQ}
        placeholder="Search name, email, phone…"
        statuses={["active", "blocked"]}
        status={status}
        setStatus={setStatus}
      />
      {loading ? (
        <Loading />
      ) : (
        <>
          <div className="overflow-x-auto rounded-xl border border-border/70 bg-card shadow-sm">
            <table className="w-full min-w-[680px] text-sm">
              <thead>
                <tr className="border-b border-border/70 bg-secondary/40 text-left text-xs uppercase tracking-wide text-muted-foreground">
                  <th className="px-4 py-2.5">Customer</th>
                  <th className="px-4 py-2.5">Contact</th>
                  <th className="px-4 py-2.5 text-right">Orders</th>
                  <th className="px-4 py-2.5 text-right">Spent</th>
                  <th className="px-4 py-2.5">Joined</th>
                  <th className="px-4 py-2.5">State</th>
                  <th className="px-4 py-2.5 text-right">Action</th>
                </tr>
              </thead>
              <tbody>
                {rows.length === 0 ? (
                  <EmptyRow colSpan={7} text="No customers match." />
                ) : (
                  rows.map((c) => (
                    <tr key={c.id} className="border-b border-border/40 last:border-0">
                      <td className="px-4 py-2.5">
                        <p className="font-semibold text-forest">{c.name}</p>
                        {c.deleteRequestAt && (
                          <p className="text-xs font-bold text-destructive">deletion requested</p>
                        )}
                      </td>
                      <td className="px-4 py-2.5 text-xs text-forest/80">
                        {c.email}
                        <br />
                        {c.phone ?? "—"}
                      </td>
                      <td className="px-4 py-2.5 text-right tabular-nums text-forest/85">{c.orders}</td>
                      <td className="px-4 py-2.5 text-right font-semibold tabular-nums text-forest">
                        {rupees(c.spent)}
                      </td>
                      <td className="px-4 py-2.5 text-xs text-muted-foreground">{fmtDay(c.createdAt)}</td>
                      <td className="px-4 py-2.5">
                        <span
                          className={`rounded-full px-2.5 py-0.5 text-xs font-bold ${
                            c.isActive ? "bg-leaf/15 text-leaf-dark" : "bg-destructive/10 text-destructive"
                          }`}
                        >
                          {c.isActive ? (c.isVerified ? "active" : "unverified") : "blocked"}
                        </span>
                      </td>
                      <td className="px-4 py-2.5 text-right">
                        <Button
                          size="sm"
                          variant="outline"
                          className={`h-7 rounded-full ${c.isActive ? "border-destructive/30 text-destructive" : "border-leaf/40 text-leaf-dark"}`}
                          onClick={() => void toggle(c)}
                        >
                          {c.isActive ? (
                            <>
                              <Ban className="mr-1 h-3 w-3" aria-hidden />
                              Block
                            </>
                          ) : (
                            <>
                              <ShieldCheck className="mr-1 h-3 w-3" aria-hidden />
                              Unblock
                            </>
                          )}
                        </Button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
          <Pager page={page} pageSize={pageSize} total={total} onPage={setPage} />
        </>
      )}
    </div>
  );
}
