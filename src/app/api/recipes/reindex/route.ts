import { NextResponse } from "next/server";
import { createClient, createServiceClient } from "@/lib/supabase/server";
import { upsertRecipeEmbedding } from "@/lib/recipe-embeddings";

function toRecipeOutput(recipe: any) {
  const {
    servings_default,
    servings_unit,
    prep_time_minutes,
    cook_time_minutes,
    total_time_minutes,
    ...rest
  } = recipe;
  return {
    ...rest,
    servings: {
      default: servings_default ?? 4,
      unit: servings_unit ?? "porcí",
    },
    timing: {
      prep_time_minutes: prep_time_minutes ?? null,
      cook_time_minutes: cook_time_minutes ?? null,
      total_time_minutes: total_time_minutes ?? null,
    },
  };
}

export async function POST() {
  try {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const admin = createServiceClient();
    const { data: recipes, error } = await admin
      .from("cookbook_recipes")
      .select("*")
      .eq("owner_id", user.id)
      .is("parent_recipe_id", null)
      .is("embedding", null)
      .limit(15);

    if (error) {
      throw error;
    }

    let indexed = 0;
    const failures: string[] = [];

    for (const recipe of recipes || []) {
      try {
        await upsertRecipeEmbedding(toRecipeOutput(recipe));
        indexed += 1;
      } catch (err: any) {
        failures.push(`${recipe.id}: ${err.message || "failed"}`);
      }
    }

    return NextResponse.json({
      indexed,
      pending: recipes?.length || 0,
      failures,
    });
  } catch (error: any) {
    console.error("Reindex error:", error);
    return NextResponse.json(
      { error: error.message || "Reindex failed" },
      { status: 500 }
    );
  }
}
