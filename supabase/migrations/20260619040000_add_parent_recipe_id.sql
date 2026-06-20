-- Add parent_recipe_id column to cookbook_recipes table to support variants
ALTER TABLE public.cookbook_recipes 
ADD COLUMN IF NOT EXISTS parent_recipe_id UUID REFERENCES public.cookbook_recipes(id) ON DELETE CASCADE;
