import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { searchRecipeIdsByEmbedding } from "@/lib/recipe-embeddings";

export async function GET(req: NextRequest) {
  try {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { searchParams } = new URL(req.url);
    const q = searchParams.get("q")?.trim();

    if (!q || q.length < 2) {
      return NextResponse.json({ ids: [], matches: [] });
    }

    const matches = await searchRecipeIdsByEmbedding(q);

    return NextResponse.json({
      ids: matches.map((m) => m.id),
      matches,
    });
  } catch (error: any) {
    console.error("Semantic search error:", error);
    return NextResponse.json(
      { error: error.message || "Semantic search failed" },
      { status: 500 }
    );
  }
}
