"use client";

// Audit log (Section 2): who changed what, when, with previous/new values.
// Operations/Finance/Support get read access; Super Admin sees everything.
import * as React from "react";
import { Toolbar, Pager, EmptyRow, Loading, api, fmtDate } from "./shared";

type AuditRow = {
  id: string;
  actorName: string;
  actorRole: string;
  action: string;
  entity: string;
  entityId: string;
  before: string | null;
  after: string | null;
  createdAt: string;
};

function Diff({ label, value }: { label: string; value: string | null }) {
  if (!value) return null;
  let pretty = value;
  try {
    pretty = JSON.stringify(JSON.parse(value), null, 1).slice(0, 240);
  } catch {
    /* plain string */
  }
  return (
    <div className="min-w-0">
      <p className="text-[0.65rem] font-bold uppercase tracking-wide text-muted-foreground">{label}</p>
      <pre className="mt-0.5 overflow-x-auto rounded-lg bg-secondary/50 p-2 font-mono text-[0.65rem] leading-tight text-forest/80">
        {pretty}
      </pre>
    </div>
  );
}

export function AuditTab() {
  const [rows, setRows] = React.useState<AuditRow[]>([]);
  const [total, setTotal] = React.useState(0);
  const [q, setQ] = React.useState("");
  const [entity, setEntity] = React.useState("all");
  const [entities, setEntities] = React.useState<string[]>([]);
  const [page, setPage] = React.useState(1);
  const [loading, setLoading] = React.useState(true);
  const [open, setOpen] = React.useState<AuditRow | null>(null);
  const pageSize = 50;

  const load = React.useCallback(async () => {
    setLoading(true);
    const { data } = await api<{ logs: AuditRow[]; total: number; entities: string[] }>(
      `/api/admin/audit?q=${encodeURIComponent(q)}&entity=${entity}&page=${page}&pageSize=${pageSize}`
    );
    setRows(data.logs ?? []);
    setTotal(data.total ?? 0);
    setEntities(data.entities ?? []);
    setLoading(false);
  }, [q, entity, page]);

  React.useEffect(() => {
    const t = window.setTimeout(() => void load(), q ? 300 : 0);
    return () => window.clearTimeout(t);
  }, [load, q]);

  return (
    <div className="space-y-3">
      <Toolbar
        q={q}
        setQ={setQ}
        placeholder="Search actor, action, id…"
        statuses={entities}
        status={entity}
        setStatus={setEntity}
      />
      {loading ? (
        <Loading />
      ) : (
        <>
          <div className="overflow-x-auto rounded-xl border border-border/70 bg-card shadow-sm">
            <table className="w-full min-w-[600px] text-sm">
              <thead>
                <tr className="border-b border-border/70 bg-secondary/40 text-left text-xs uppercase tracking-wide text-muted-foreground">
                  <th className="px-4 py-2.5">When</th>
                  <th className="px-4 py-2.5">Who</th>
                  <th className="px-4 py-2.5">Action</th>
                  <th className="px-4 py-2.5">Entity</th>
                </tr>
              </thead>
              <tbody>
                {rows.length === 0 ? (
                  <EmptyRow colSpan={4} text="No audit entries match." />
                ) : (
                  rows.map((r) => (
                    <tr
                      key={r.id}
                      onClick={() => setOpen(r)}
                      className="cursor-pointer border-b border-border/40 last:border-0 hover:bg-secondary/30"
                    >
                      <td className="px-4 py-2.5 text-xs text-muted-foreground">{fmtDate(r.createdAt)}</td>
                      <td className="px-4 py-2.5">
                        <p className="text-forest/90">{r.actorName}</p>
                        <p className="text-[0.65rem] text-muted-foreground">{r.actorRole}</p>
                      </td>
                      <td className="px-4 py-2.5 font-mono text-xs text-forest/85">{r.action}</td>
                      <td className="px-4 py-2.5 text-xs text-muted-foreground">
                        {r.entity} · {r.entityId.slice(-8)}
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

      {open && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
          onClick={() => setOpen(null)}
        >
          <div
            className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-2xl border border-border bg-background p-5"
            onClick={(e) => e.stopPropagation()}
          >
            <p className="font-display text-lg text-forest">
              <span className="font-mono text-sm">{open.action}</span>
            </p>
            <p className="mt-1 text-xs text-muted-foreground">
              {open.actorName} ({open.actorRole}) · {fmtDate(open.createdAt)} · {open.entity} {open.entityId}
            </p>
            <div className="mt-3 space-y-2">
              <Diff label="Before" value={open.before} />
              <Diff label="After" value={open.after} />
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
