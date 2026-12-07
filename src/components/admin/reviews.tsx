"use client";

// Reviews moderation (Section 2): approve/hide, verify, delete — with photos.
import * as React from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Star, BadgeCheck, Eye, EyeOff, Trash2, Loader2 } from "lucide-react";
import { api, fmtDate } from "./shared";

type AdminReview = {
  id: string;
  author: string;
  city?: string | null;
  rating: number;
  title: string;
  body: string;
  photos?: string[];
  verified: boolean;
  approved: boolean;
  createdAt: string;
  product: { name: string; slug: string };
};

export function ReviewsTab({canManage=true}:{canManage?:boolean}={}) {
  const [reviews, setReviews] = React.useState<AdminReview[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [error,setError]=React.useState(""),[actionError,setActionError]=React.useState(""),[busy,setBusy]=React.useState(false);

  const load = React.useCallback(async () => {
    setLoading(true);
    setError("");try{const {ok,data}=await api<{reviews:AdminReview[]}>("/api/admin/reviews");if(!ok)throw Error();setReviews(data.reviews??[]);}catch{setError("Review register unavailable.");}finally{setLoading(false);}
  }, []);

  React.useEffect(() => {
    void load();
  }, [load]);

  const patch = async (r:AdminReview, body: Record<string, unknown>) => {
    if(!canManage||busy)return;setBusy(true);setActionError("");try{const { ok,data } = await api<{error?:string}>(`/api/admin/reviews/${r.id}`, {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({...body,expected:{approved:r.approved,verified:r.verified}}),
    });
    if(!ok){setActionError(data.error??"Could not update review");}await load();
    }catch{setActionError("Connection interrupted. Refresh reviews before retrying.");}finally{setBusy(false);}
  };

  const remove = async (id: string) => {
    if (!canManage||busy||!window.confirm("Delete this review permanently?")) return;
    setBusy(true);setActionError("");try{const { ok } = await api(`/api/admin/reviews/${id}`, { method: "DELETE" });
    if(!ok)setActionError("Could not delete the review");else toast.success("Review deleted");await load();
    }catch{setActionError("Connection interrupted. Refresh reviews before retrying.");}finally{setBusy(false);}
  };

  if(error)return <div role="alert">{error} <Button variant="outline" onClick={()=>void load()}>Retry</Button></div>;
  if (loading)
    return (
      <div className="flex items-center justify-center gap-2 py-14 text-sm text-muted-foreground">
        <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> Fetching reviews…
      </div>
    );

  return (
    <div className="grid gap-4 md:grid-cols-2">
      {actionError&&<p role="alert" className="md:col-span-2 text-destructive">{actionError} <Button variant="outline" onClick={()=>void load()}>Refresh reviews</Button></p>}
      {reviews.length === 0 && (
        <p className="py-14 text-center text-sm text-muted-foreground md:col-span-2">No reviews yet.</p>
      )}
      {reviews.map((r) => (
        <div
          key={r.id} data-review-id={r.id}
          className={`rounded-2xl border bg-card p-5 ${
            r.approved ? "border-border" : "border-destructive/30 opacity-80"
          }`}
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <span className="flex items-center gap-0.5">
                {[1, 2, 3, 4, 5].map((i) => (
                  <Star
                    key={i}
                    className={i <= r.rating ? "h-3.5 w-3.5 fill-gold text-gold" : "h-3.5 w-3.5 text-gold/40"}
                    aria-hidden="true"
                  />
                ))}
              </span>
              <span className="text-[0.8rem] font-semibold text-foreground">{r.title}</span>
            </div>
            <div className="flex items-center gap-1.5">
              {r.verified && (
                <Badge className="gap-0.5 border border-leaf/40 bg-accent px-1.5 text-[0.6rem] font-bold text-leaf-dark">
                  <BadgeCheck className="h-3 w-3" aria-hidden="true" />
                  verified
                </Badge>
              )}
              <Badge
                variant="outline"
                className={
                  r.approved
                    ? "border-leaf/40 bg-leaf/10 text-leaf-dark"
                    : "border-destructive/30 bg-destructive/10 text-destructive"
                }
              >
                {r.approved ? "live" : "hidden"}
              </Badge>
            </div>
          </div>
          <p className="mt-2 text-[0.78rem] leading-relaxed text-muted-foreground">{r.body}</p>
          {r.photos && r.photos.length > 0 && (
            <div className="mt-2 flex flex-wrap gap-1.5">
              {r.photos.map((p) => (
                <img key={p} src={p} alt="Review photo" className="h-16 w-16 rounded-lg object-cover" />
              ))}
            </div>
          )}
          <p className="mt-2 text-[0.68rem] text-muted-foreground">
            {r.author}
            {r.city ? ` · ${r.city}` : ""} on {r.product.name} · {fmtDate(r.createdAt)}
          </p>
          {canManage&&<div className="mt-3 flex flex-wrap gap-2">
            <Button
              variant="outline"
              size="sm"
              disabled={busy} onClick={() => void patch(r, { approved: !r.approved })}
              className="h-8 rounded-full text-[0.72rem]"
            >
              {r.approved ? (
                <>
                  <EyeOff className="mr-1 h-3.5 w-3.5" aria-hidden="true" />
                  Hide
                </>
              ) : (
                <>
                  <Eye className="mr-1 h-3.5 w-3.5" aria-hidden="true" />
                  Publish
                </>
              )}
            </Button>
            <Button
              variant="outline"
              size="sm"
              disabled={busy} onClick={() => void patch(r, { verified: !r.verified })}
              className="h-8 rounded-full text-[0.72rem]"
            >
              <BadgeCheck className="mr-1 h-3.5 w-3.5" aria-hidden="true" />
              {r.verified ? "Un-verify" : "Verify"}
            </Button>
            <Button
              variant="outline"
              size="sm"
              disabled={busy} onClick={() => void remove(r.id)}
              className="h-8 rounded-full border-destructive/30 text-destructive hover:bg-destructive/10 text-[0.72rem]"
            >
              <Trash2 className="mr-1 h-3.5 w-3.5" aria-hidden="true" />
              Delete
            </Button>
          </div>}
        </div>
      ))}
    </div>
  );
}
