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

export function ReviewsTab() {
  const [reviews, setReviews] = React.useState<AdminReview[]>([]);
  const [loading, setLoading] = React.useState(true);

  const load = React.useCallback(async () => {
    setLoading(true);
    const { data } = await api<{ reviews: AdminReview[] }>("/api/admin/reviews");
    setReviews(data.reviews ?? []);
    setLoading(false);
  }, []);

  React.useEffect(() => {
    void load();
  }, [load]);

  const patch = async (id: string, body: Record<string, unknown>) => {
    const { ok } = await api(`/api/admin/reviews/${id}`, {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
    });
    if (!ok) {
      toast.error("Could not update the review");
      return;
    }
    void load();
  };

  const remove = async (id: string) => {
    if (!window.confirm("Delete this review permanently?")) return;
    const { ok } = await api(`/api/admin/reviews/${id}`, { method: "DELETE" });
    if (!ok) {
      toast.error("Could not delete the review");
      return;
    }
    toast.success("Review deleted");
    void load();
  };

  if (loading)
    return (
      <div className="flex items-center justify-center gap-2 py-14 text-sm text-muted-foreground">
        <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> Fetching reviews…
      </div>
    );

  return (
    <div className="grid gap-4 md:grid-cols-2">
      {reviews.length === 0 && (
        <p className="py-14 text-center text-sm text-muted-foreground md:col-span-2">No reviews yet.</p>
      )}
      {reviews.map((r) => (
        <div
          key={r.id}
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
                // eslint-disable-next-line @next/next/no-img-element
                <img key={p} src={p} alt="Review photo" className="h-16 w-16 rounded-lg object-cover" />
              ))}
            </div>
          )}
          <p className="mt-2 text-[0.68rem] text-muted-foreground">
            {r.author}
            {r.city ? ` · ${r.city}` : ""} on {r.product.name} · {fmtDate(r.createdAt)}
          </p>
          <div className="mt-3 flex flex-wrap gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={() => void patch(r.id, { approved: !r.approved })}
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
              onClick={() => void patch(r.id, { verified: !r.verified, approved: true })}
              className="h-8 rounded-full text-[0.72rem]"
            >
              <BadgeCheck className="mr-1 h-3.5 w-3.5" aria-hidden="true" />
              {r.verified ? "Un-verify" : "Verify"}
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={() => void remove(r.id)}
              className="h-8 rounded-full border-destructive/30 text-destructive hover:bg-destructive/10 text-[0.72rem]"
            >
              <Trash2 className="mr-1 h-3.5 w-3.5" aria-hidden="true" />
              Delete
            </Button>
          </div>
        </div>
      ))}
    </div>
  );
}
