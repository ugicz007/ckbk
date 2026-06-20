import { createClient, createServiceClient } from "./supabase/server";
import { runAIModel } from "./cloudflare-ai";
import { buildRecipeSearchText } from "./recipe-text";

export const EMBEDDING_MODEL = "@cf/baai/bge-m3";
export const EMBEDDING_DIMENSIONS = 1024;

function extractEmbeddingVector(output: any): number[] {
  const candidates = [
    output?.data?.[0],
    output?.data,
    output?.result?.data?.[0],
    output?.result?.data,
    output?.response?.data?.[0],
    output?.response?.data,
  ];

  for (const candidate of candidates) {
    if (Array.isArray(candidate) && candidate.length > 0 && typeof candidate[0] === "number") {
      return candidate as number[];
    }
  }

  throw new Error("Unexpected embedding model response format");
}

export async function generateEmbedding(text: string): Promise<number[]> {
  const trimmed = text.trim().slice(0, 8000);
  if (!trimmed) {
    throw new Error("Cannot embed empty text");
  }

  const output = await runAIModel(EMBEDDING_MODEL, { text: trimmed });
  return extractEmbeddingVector(output);
}

export function embeddingToPgVector(values: number[]): string {
  return `[${values.join(",")}]`;
}

export async function upsertRecipeEmbedding(recipe: any): Promise<void> {
  const searchText = buildRecipeSearchText(recipe);
  if (!searchText.trim()) {
    return;
  }

  const embedding = await generateEmbedding(searchText);
  const admin = createServiceClient();

  const { error } = await admin
    .from("cookbook_recipes")
    .update({
      search_text: searchText,
      embedding: embeddingToPgVector(embedding),
    })
    .eq("id", recipe.id);

  if (error) {
    console.error("Failed to store recipe embedding:", error);
    throw error;
  }
}

export async function searchRecipeIdsByEmbedding(
  query: string,
  matchCount = 30,
  matchThreshold = 0.25
): Promise<Array<{ id: string; similarity: number }>> {
  const embedding = await generateEmbedding(query);
  const supabase = await createClient();

  const { data, error } = await supabase.rpc("cookbook_match_recipes", {
    query_embedding: embeddingToPgVector(embedding),
    match_count: matchCount,
    match_threshold: matchThreshold,
  });

  if (error) {
    console.error("Semantic search RPC failed:", error);
    throw error;
  }

  return (data || []) as Array<{ id: string; similarity: number }>;
}
