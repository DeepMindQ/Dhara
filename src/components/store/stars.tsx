import { Star } from "lucide-react";
import { cn } from "@/lib/utils";

export function Stars({
  value,
  size = 14,
  className,
}: {
  value: number;
  size?: number;
  className?: string;
}) {
  return (
    <span className={cn("inline-flex items-center gap-0.5", className)} aria-hidden="true">
      {[1, 2, 3, 4, 5].map((i) => (
        <Star
          key={i}
          style={{ width: size, height: size }}
          className={cn(
            "shrink-0",
            i <= Math.floor(value)
              ? "fill-gold text-gold"
              : i - 0.5 <= value
                ? "fill-gold/50 text-gold"
                : "fill-transparent text-gold/40"
          )}
        />
      ))}
    </span>
  );
}

export function RatingLine({
  value,
  count,
  className,
}: {
  value: number;
  count: number;
  className?: string;
}) {
  return (
    <span className={cn("inline-flex items-center gap-1.5", className)}>
      <Stars value={value} />
      <span className="text-[0.72rem] font-semibold text-foreground/80">
        {value.toFixed(1)}
      </span>
      {count > 0 && (
        <span className="text-[0.72rem] font-medium text-muted-foreground">
          ({count} {count === 1 ? "review" : "reviews"})
        </span>
      )}
    </span>
  );
}
