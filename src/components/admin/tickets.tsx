"use client";

// Support ticket management (Section 2): queue with status filters, thread
// view with replies, assignment and resolution tracking.
import * as React from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { StatusChip, Toolbar, Pager, EmptyRow, Loading, api, fmtDate } from "./shared";
import { Send, UserCheck } from "lucide-react";

type Ticket = {
  id: string;
  ticketNo: string;
  subject: string;
  category: string;
  status: string;
  priority: string;
  orderNo: string | null;
  name: string;
  email: string;
  assignedTo: string | null;
  createdAt: string;
  updatedAt: string;
};

type TicketThread = Ticket & {
  messages: { id: string; sender: string; authorName: string; body: string; createdAt: string }[];
  user: { name: string; email: string; phone: string } | null;
};

export function TicketsTab({canManage=true,initialStatus="all"}:{canManage?:boolean;initialStatus?:string}={}) {
  const [rows, setRows] = React.useState<Ticket[]>([]);
  const [total, setTotal] = React.useState(0);
  const [status, setStatus] = React.useState(initialStatus);
  const [q, setQ] = React.useState("");
  const [page, setPage] = React.useState(1);
  const [loading, setLoading] = React.useState(true);
  const [error,setError]=React.useState(false),[priority,setPriority]=React.useState("all"),[assignment,setAssignment]=React.useState("all"),[queue,setQueue]=React.useState<{open:number;high:number;unassigned:number;mine:number}|null>(null);
  const sequence=React.useRef(0),threadSequence=React.useRef(0);
  const [thread, setThread] = React.useState<TicketThread | null>(null);
  const [reply, setReply] = React.useState("");
  const [busy, setBusy] = React.useState(false);
  const [actionError,setActionError]=React.useState("");
  const pageSize = 20;

  const load = React.useCallback(async () => {
    const seq=++sequence.current;setLoading(true);setError(false);
    try{const {ok,data}=await api<{tickets:Ticket[];total:number;queue:{open:number;high:number;unassigned:number;mine:number}}>(`/api/admin/tickets?q=${encodeURIComponent(q)}&status=${status}&page=${page}&pageSize=${pageSize}&priority=${priority}&assignment=${assignment}`);if(seq!==sequence.current)return;if(!ok)throw Error();setRows(data.tickets);setTotal(data.total);setQueue(data.queue);}catch{if(seq===sequence.current)setError(true);}finally{if(seq===sequence.current)setLoading(false);}
  }, [q,status,page,priority,assignment]);

  React.useEffect(() => {
    const t = window.setTimeout(() => void load(), q ? 300 : 0);
    return () => {window.clearTimeout(t);sequence.current++;};
  }, [load, q]);

  const openThread = async (t: Ticket) => {
    const seq=++threadSequence.current;try{const {ok,data}=await api<{ticket:TicketThread}>(`/api/admin/tickets?ticket=${encodeURIComponent(t.ticketNo)}`);if(seq!==threadSequence.current)return;if(!ok)throw Error();setThread(data.ticket);}catch{if(seq===threadSequence.current)toast.error("Ticket could not be loaded");}
  };

  const act = async (body: Record<string, unknown>, msg: string) => {
    if (!thread||busy||!canManage) return;
    setBusy(true);setActionError("");
    try{
    const { ok, data } = await api<{ error?: string }>("/api/admin/tickets", {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ ticketNo: thread.ticketNo, expectedUpdatedAt:thread.updatedAt, ...body }),
    });
    if (ok) {
      toast.success(msg);
      setReply("");
      await openThread(thread);
      void load();
    } else {setActionError(data.error??"Ticket update failed");await openThread(thread);}
    }catch{setActionError("Connection interrupted. Refresh the thread to verify whether the update was saved before retrying.");await openThread(thread);}finally{setBusy(false);}
  };

  return (
    <div className="space-y-3">
      {!loading&&!error&&queue&&<div className="grid grid-cols-2 gap-2 sm:grid-cols-4">{[["Active tickets",queue.open],["High priority",queue.high],["Unassigned",queue.unassigned],["Assigned to me",queue.mine]].map(([label,value])=><div key={label} className="rd15-kpi rounded-lg border bg-card p-3"><p className="text-xs text-muted-foreground">{label}</p><p className="text-xl font-semibold tabular-nums">{value}</p></div>)}</div>}
      <Toolbar
        q={q}
        setQ={v=>{setQ(v);setPage(1);}}
        placeholder="Search ticket no, subject, customer…"
        statuses={["open_queue","open", "in_progress", "resolved", "closed"]}
        status={status}
        setStatus={v=>{setStatus(v);setPage(1);}}
      />
      <div className="flex flex-wrap items-center gap-3"><label className="text-sm">Priority <select aria-label="Ticket priority" className="rounded border bg-card p-2" value={priority} onChange={e=>{setPriority(e.target.value);setPage(1);}}>{["all","low","normal","high"].map(s=><option key={s}>{s}</option>)}</select></label><label className="text-sm">Assignment <select aria-label="Ticket assignment" className="rounded border bg-card p-2" value={assignment} onChange={e=>{setAssignment(e.target.value);setPage(1);}}>{["all","mine","unassigned"].map(s=><option key={s}>{s}</option>)}</select></label><Button variant="outline" size="sm" onClick={()=>void load()}>Refresh</Button></div>
      {error?<div role="alert" className="rounded border p-4">Support queue unavailable. <Button variant="outline" onClick={()=>void load()}>Retry</Button></div>:loading ? (
        <Loading />
      ) : (
        <>
          <div className="overflow-x-auto rounded-xl border border-border/70 bg-card shadow-sm">
            <table className="w-full min-w-[640px] text-sm">
              <thead>
                <tr className="border-b border-border/70 bg-secondary/40 text-left text-xs uppercase tracking-wide text-muted-foreground">
                  <th className="px-4 py-2.5">Ticket</th>
                  <th className="px-4 py-2.5">Subject</th>
                  <th className="px-4 py-2.5">Customer</th>
                  <th className="px-4 py-2.5">Category</th>
                  <th className="px-4 py-2.5">Priority</th>
                  <th className="px-4 py-2.5">Status</th>
                  <th className="px-4 py-2.5">Updated</th>
                </tr>
              </thead>
              <tbody>
                {rows.length === 0 ? (
                  <EmptyRow colSpan={7} text="No tickets match." />
                ) : (
                  rows.map((t) => (
                    <tr
                      key={t.id}
                      onClick={() => void openThread(t)}
                      className="cursor-pointer border-b border-border/40 last:border-0 hover:bg-secondary/30"
                    >
                      <td className="px-4 py-2.5 font-semibold text-forest"><button className="text-left underline" onClick={e=>{e.stopPropagation();setReply("");setActionError("");void openThread(t);}}>{t.ticketNo}</button><p className="text-xs font-normal text-muted-foreground">{t.assignedTo?"Assigned":"Unassigned"}</p></td>
                      <td className="px-4 py-2.5 text-forest/85">{t.subject}</td>
                      <td className="px-4 py-2.5 text-xs text-forest/75">
                        {t.name}
                        <br />
                        {t.email}
                      </td>
                      <td className="px-4 py-2.5 text-xs text-muted-foreground">
                        {t.category}
                        {t.orderNo ? ` · ${t.orderNo}` : ""}
                      </td>
                      <td className="px-4 py-2.5">
                        <span
                          className={`rounded-full px-2.5 py-0.5 text-xs font-bold ${
                            t.priority === "high" ? "bg-destructive/10 text-destructive" : "bg-espresso/10 text-forest"
                          }`}
                        >
                          {t.priority}
                        </span>
                      </td>
                      <td className="px-4 py-2.5">
                        <StatusChip status={t.status} />
                      </td>
                      <td className="px-4 py-2.5 text-xs text-muted-foreground">{fmtDate(t.updatedAt)}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
          <Pager page={page} pageSize={pageSize} total={total} onPage={setPage} />
        </>
      )}

      {thread && (
        <Dialog open onOpenChange={(o) => {if(!o&&!busy){threadSequence.current++;setThread(null);setReply("");}}}>
          <DialogContent className="max-h-[92vh] max-w-lg overflow-y-auto rounded-2xl bg-background" showCloseButton={!busy}>
            <DialogHeader>
              <DialogTitle className="flex flex-wrap items-center gap-2 font-display text-lg text-forest">
                {thread.ticketNo} <StatusChip status={thread.status} />
                <span className={`rounded-full px-2 py-0.5 text-xs font-bold ${thread.priority === "high" ? "bg-destructive/10 text-destructive" : "bg-espresso/10 text-forest"}`}>
                  {thread.priority}
                </span>
              </DialogTitle>
            </DialogHeader>
            {actionError&&<p role="alert" className="rounded border p-3 text-destructive">{actionError}</p>}
            <div className="space-y-3 text-sm">
              <p className="text-forest/85">
                <strong>{thread.subject}</strong> · {thread.category}
                {thread.orderNo ? ` · order ${thread.orderNo}` : ""}
              </p>
              <p className="text-xs text-muted-foreground">
                {thread.name} · {thread.email}
                {thread.user?.phone ? ` · ${thread.user.phone}` : ""}
              </p>
              <div className="space-y-2">
                {thread.messages.map((m) => (
                  <div
                    key={m.id}
                    className={`rounded-xl p-3 ${m.sender === "admin" ? "bg-leaf/10 text-forest" : "bg-secondary/40 text-forest/85"}`}
                  >
                    <p className="text-xs font-semibold text-forest/70">
                      {m.authorName} · {fmtDate(m.createdAt)}
                    </p>
                    <p className="mt-1 whitespace-pre-wrap">{m.body}</p>
                  </div>
                ))}
              </div>

              {canManage && !["resolved", "closed"].includes(thread.status) && (
                <>
                  <div className="flex gap-2">
                    <Textarea
                      className="bg-card"
                      rows={2} maxLength={2000}
                      value={reply}
                      onChange={(e) => setReply(e.target.value)}
                      placeholder="Reply to the customer…"
                      aria-label="Reply"
                    />
                    <Button
                      className="shrink-0 rounded-full bg-leaf-dark text-cream"
                      disabled={busy || !reply.trim()}
                      onClick={() => void act({ action: "reply", message: reply }, "Reply recorded — in-app notification created")}
                      aria-label="Send reply"
                    >
                      <Send className="h-4 w-4" aria-hidden />
                    </Button>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <Button size="sm" variant="outline" className="rounded-full" disabled={busy} onClick={() => void act({ action: "assign" }, "Ticket assigned to you")}>
                      <UserCheck className="mr-1 h-3.5 w-3.5" aria-hidden />
                      Assign to me
                    </Button>
                    <Button size="sm" variant="outline" className="rounded-full" disabled={busy||thread.status==="in_progress"} onClick={() => void act({ action: "status", status: "in_progress" }, "Marked in progress")}>
                      In progress
                    </Button>
                    <Button size="sm" className="rounded-full bg-leaf-dark text-cream" disabled={busy} onClick={() => void act({ action: "status", status: "resolved" }, "Ticket resolved")}>
                      Resolve
                    </Button>
                    <Button size="sm" variant="outline" className="rounded-full" disabled={busy} onClick={() => void act({ action: "priority", priority: thread.priority === "high" ? "normal" : "high" }, "Priority updated")}>
                      {thread.priority === "high" ? "Set normal priority" : "Set high priority"}
                    </Button>
                  </div>
                </>
              )}
              {canManage && thread.status === "resolved" && (
                <div className="flex gap-2"><Button size="sm" variant="outline" disabled={busy} onClick={()=>void act({action:"status",status:"open"},"Ticket reopened")}>Reopen ticket</Button><Button size="sm" variant="outline" className="rounded-full" disabled={busy} onClick={() => void act({ action: "status", status: "closed" }, "Ticket closed")}>
                  Close ticket
                </Button></div>
              )}
            </div>
          </DialogContent>
        </Dialog>
      )}
    </div>
  );
}

void Input;
