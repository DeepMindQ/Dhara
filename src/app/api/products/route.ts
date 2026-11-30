import { NextResponse } from "next/server";
import { db } from "@/lib/db";

export async function GET() {
  try {
    const products = await db.product.findMany({
      orderBy: { sortOrder: "asc" },
    });
    return NextResponse.json(
      products.map((p) => ({ ...p, packs: JSON.parse(p.packs) }))
    );
  } catch (error) {
    console.error("GET /api/products", error);
    return NextResponse.json(
      { error: "Could not load products" },
      { status: 500 }
    );
  }
}
