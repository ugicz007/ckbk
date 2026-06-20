-- Semantic search for cookbook recipes (pgvector + Cloudflare bge-m3 embeddings)

CREATE EXTENSION IF NOT EXISTS vector WITH SCHEMA extensions;

ALTER TABLE public.cookbook_recipes
  ADD COLUMN IF NOT EXISTS search_text TEXT,
  ADD COLUMN IF NOT EXISTS embedding extensions.vector(1024);

CREATE INDEX IF NOT EXISTS cookbook_recipes_embedding_hnsw_idx
  ON public.cookbook_recipes
  USING hnsw (embedding extensions.vector_cosine_ops);

CREATE OR REPLACE FUNCTION public.cookbook_match_recipes(
  query_embedding extensions.vector(1024),
  match_count int DEFAULT 30,
  match_threshold float DEFAULT 0.25
)
RETURNS TABLE (
  id uuid,
  similarity float
)
LANGUAGE sql
STABLE
SECURITY INVOKER
SET search_path = public, extensions
AS $$
  SELECT
    r.id,
    (1 - (r.embedding OPERATOR(extensions.<=>) query_embedding))::float AS similarity
  FROM public.cookbook_recipes r
  WHERE r.embedding IS NOT NULL
    AND r.parent_recipe_id IS NULL
    AND (1 - (r.embedding OPERATOR(extensions.<=>) query_embedding)) > match_threshold
    AND (
      r.owner_id = auth.uid()
      OR r.is_public = TRUE
      OR EXISTS (
        SELECT 1 FROM public.cookbook_recipe_permissions p
        WHERE p.recipe_id = r.id AND p.user_id = auth.uid()
      )
    )
  ORDER BY r.embedding OPERATOR(extensions.<=>) query_embedding
  LIMIT match_count;
$$;

GRANT EXECUTE ON FUNCTION public.cookbook_match_recipes(extensions.vector, int, float) TO authenticated;
