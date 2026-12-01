"use client";
// Customer reviews written on this device, merged with the seeded reviews.
import { create } from "zustand";
import { persist } from "zustand/middleware";
import type { Review } from "./social";

type ReviewsState = {
  bySlug: Record<string, Review[]>;
  add: (slug: string, review: Omit<Review, "id" | "verified">) => void;
};

export const useReviews = create<ReviewsState>()(
  persist(
    (set) => ({
      bySlug: {},
      add: (slug, review) =>
        set((s) => ({
          bySlug: {
            ...s.bySlug,
            [slug]: [
              { ...review, id: `my-${Date.now()}`, verified: true },
              ...(s.bySlug[slug] ?? []),
            ],
          },
        })),
    }),
    { name: "dhara-reviews" }
  )
);
