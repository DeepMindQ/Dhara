"use client";

// Reports & analytics (Section 6): date-filtered report types with sorting
// and CSV/Excel export. Every number from real transactions.
import * as React from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { EmptyRow, Loading, api } from "./shared";
import { Download, FileBarChart } from "lucide-react";
import {BarChart,Bar,CartesianGrid,ResponsiveContainer,XAxis,YAxis,Tooltip} from "recharts";

const REPORTS = [
  ["sales", "Sales (daily / weekly / monthly)"],
  ["products", "Product-wise sales"],
  ["categories", "Category-wise sales"],
  ["order_status", "Order status report"],
  ["inventory", "Inventory report"],
  ["low_stock", "Low-stock report"],
  ["batches", "Batch / expiry report (food traceability)"],
  ["customers", "Customer purchase report"],
  ["payments", "Payment transaction report"],
  ["settlements", "Settlement report"],
  ["cancellations", "Cancellation report"],
  ["returns_refunds", "Returns & refunds report"],
  ["gst", "GST & tax report"],
  ["coupons", "Discount & coupon report"],
] as const;

type Report = { type:string; columns: string[]; rows: Record<string, string | number>[]; summary: string; count: number;scope?:{asOf:string;dateBasis:string;from:string|null;to:string|null;granularity:string} };

export function ReportsTab({restricted=false,initialFrom="",initialTo=""}:{restricted?:boolean;initialFrom?:string;initialTo?:string}={}) {
  const [type, setType] = React.useState<string>("sales");
  const [granularity, setGranularity] = React.useState("month");
  const [from, setFrom] = React.useState(initialFrom);
  const [to, setTo] = React.useState(initialTo);
  const [report, setReport] = React.useState<Report | null>(null);
  const [loading, setLoading] = React.useState(true);
  const [error,setError]=React.useState(false);
  const sequence=React.useRef(0);
  const [sort, setSort] = React.useState<{ col: string; dir: 1 | -1 } | null>(null);

  const load = React.useCallback(async () => {
    const seq=++sequence.current;setLoading(true);setError(false);setReport(null);
    const url = `/api/admin/reports?type=${type}&granularity=${granularity}&from=${from}&to=${to}`;
    try{const {ok,data}=await api<Report>(url);if(seq!==sequence.current)return;if(!ok)throw Error();setReport(data);setSort(null);setError(false);}catch{if(seq===sequence.current){setError(true);setReport(null);}}finally{if(seq===sequence.current)setLoading(false);}
  }, [type, granularity, from, to]);

  React.useEffect(() => {
    void load();return()=>{sequence.current++;};
  }, [load]);

  const rows = React.useMemo(() => {
    if (!report) return [];
    if (!sort) return report.rows;
    return [...report.rows].sort((a, b) => {
      const av = a[sort.col];
      const bv = b[sort.col];
      const an = typeof av === "number";
      const bn = typeof bv === "number";
      const cmp = an && bn ? av - bv : String(av).localeCompare(String(bv));
      return cmp * sort.dir;
    });
  }, [report, sort]);

  const current=Boolean(report&&report.type===type&&report.scope?.from===(from||null)&&report.scope?.to===(to||null)&&report.scope?.granularity===granularity&&!loading&&!error);
  const header = (col: string) => (
    <th
      key={col}
      className="px-4 py-2.5 text-left"
      aria-sort={sort?.col===col?(sort.dir===1?"ascending":"descending"):"none"}
    >
      <button type="button" className="cursor-pointer select-none hover:text-forest" aria-label={`Sort by ${col}`} onClick={()=>setSort(s=>s?.col===col?{col,dir:s.dir===1?-1:1}:{col,dir:1})}>
      {col.replace(/_/g, " ")}
      {sort?.col === col ? (sort.dir === 1 ? " ▲" : " ▼") : ""}
      </button>
    </th>
  );

  return (
    <div className="space-y-3">
      <div className="rd15-filter-panel flex flex-wrap items-center gap-2 rounded-lg border bg-card p-3">
        <Select value={type} onValueChange={setType}>
          <SelectTrigger className="h-9 w-full max-w-72 rounded-md bg-card text-sm" aria-label="Report type">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {REPORTS.filter(([k])=>!restricted||!["customers","payments","settlements","gst","returns_refunds"].includes(k)).map(([k, label]) => (
              <SelectItem key={k} value={k}>
                {label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        {type === "sales" && (
          <Select value={granularity} onValueChange={setGranularity}>
            <SelectTrigger className="h-9 w-32 rounded-full bg-card text-sm" aria-label="Granularity">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="day">Daily</SelectItem>
              <SelectItem value="week">Weekly</SelectItem>
              <SelectItem value="month">Monthly</SelectItem>
            </SelectContent>
          </Select>
        )}
        <Input type="date" value={from} onChange={(e) => setFrom(e.target.value)} className="h-9 w-36 rounded-full bg-card text-sm" aria-label="From date" />
        <Input type="date" value={to} onChange={(e) => setTo(e.target.value)} className="h-9 w-36 rounded-full bg-card text-sm" aria-label="To date" />
        {current?<><Button asChild size="sm" className="rounded-full bg-leaf-dark text-cream">
          <a
            href={`/api/admin/reports?type=${type}&granularity=${granularity}&from=${from}&to=${to}&format=csv`}
            download
          >
            <Download className="mr-1 h-3.5 w-3.5" aria-hidden />
            Export CSV
          </a>
        </Button>
        <Button asChild size="sm" variant="outline"><a href={`/api/admin/reports?type=${type}&granularity=${granularity}&from=${from}&to=${to}&format=xlsx`} download><Download className="mr-1 h-4 w-4"/>Export Excel (.xlsx)</a></Button></>:<><Button disabled size="sm">Export CSV</Button><Button disabled size="sm" variant="outline">Export Excel (.xlsx)</Button></>}
      </div>

      {report?.scope&&<p className="text-xs text-muted-foreground">{report.scope.dateBasis} · As of {new Date(report.scope.asOf).toLocaleString("en-IN",{timeZone:"Asia/Kolkata"})}. Exports use a fresh snapshot.</p>}
      {report && (
        <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
          <FileBarChart className="h-3.5 w-3.5" aria-hidden />
          {report.summary} · {report.count} rows · click a column to sort
        </p>
      )}

      {!loading&&report&&rows.length>0&&["sales","products","categories","order_status"].includes(type)&&<section className="rounded-xl border bg-card p-4"><h2 className="font-semibold">Visual analysis · {type==="sales"?"Order value less completed refunds":type==="order_status"?"Orders by status":"Gross merchandise value"}</h2><p className="text-xs text-muted-foreground">First 20 rows in current sort order.</p><div className="mt-4 h-72"><ResponsiveContainer width="100%" height="100%"><BarChart data={rows.slice(0,20)}><CartesianGrid stroke="#e2e8f0" strokeDasharray="3 3" vertical={false}/><XAxis dataKey={report.columns[0]} tick={{fontSize:10}}/><YAxis tick={{fontSize:11}}/><Tooltip/><Bar dataKey={type==="sales"?"net_sales":type==="order_status"?"orders":"revenue"} fill="#176b62" radius={[4,4,0,0]}/></BarChart></ResponsiveContainer></div></section>}
      {error?<div role="alert" className="rounded-xl border p-4">Report unavailable. <Button variant="outline" onClick={()=>void load()}>Retry</Button></div>:loading ? (
        <Loading />
      ) : (
        <div className="rd15-register min-w-0 overflow-x-auto rounded-xl border border-border/70 bg-card shadow-sm">
          <table className="w-full min-w-[520px] text-sm">
            <thead>
              <tr className="border-b border-border/70 bg-secondary/40 text-xs uppercase tracking-wide text-muted-foreground">
                {report?.columns.map(header)}
              </tr>
            </thead>
            <tbody>
              {!report || rows.length === 0 ? (
                <EmptyRow colSpan={report?.columns.length ?? 1} text="No data for this range." />
              ) : (
                rows.map((r, i) => (
                  <tr key={i} className="border-b border-border/40 last:border-0">
                    {report.columns.map((c) => (
                      <td key={c} className="px-4 py-2 text-forest/85">
                        {typeof r[c] === "number" && !/unknown|count|orders|uses|date|kind/.test(c) && /amount|revenue|spent|total|value|price|charges|bank_credit|settlement|discount|net|refund|taxable|cgst|sgst|tax/.test(c)
                          ? `₹${(r[c] as number).toLocaleString("en-IN")}`
                          : String(r[c] ?? "")}
                      </td>
                    ))}
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
