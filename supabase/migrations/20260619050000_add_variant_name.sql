-- Add variant_name column to cookbook_recipes table to support custom variant names
ALTER TABLE public.cookbook_recipes 
ADD COLUMN IF NOT EXISTS variant_name TEXT;
