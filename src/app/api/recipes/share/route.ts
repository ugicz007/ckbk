import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { shareRecipe, getRecipeShares } from "@/lib/db";

export async function GET(req: NextRequest) {
  try {
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();

    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { searchParams } = new URL(req.url);
    const recipeId = searchParams.get("recipeId");

    if (!recipeId) {
      return NextResponse.json({ error: "Recipe ID is required" }, { status: 400 });
    }

    const shares = await getRecipeShares(recipeId, user.id);
    return NextResponse.json({ shares });
  } catch (error: any) {
    console.error("Error fetching recipe shares:", error);
    return NextResponse.json({ error: error.message || "Internal server error" }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();

    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { recipeId, email, permissionLevel } = await req.json();

    if (!recipeId || !email || !permissionLevel) {
      return NextResponse.json({ error: "recipeId, email, and permissionLevel are required" }, { status: 400 });
    }

    const share = await shareRecipe(recipeId, email, permissionLevel, user.id);
    return NextResponse.json({ share });
  } catch (error: any) {
    console.error("Error sharing recipe:", error);
    return NextResponse.json({ error: error.message || "Internal server error" }, { status: 500 });
  }
}
