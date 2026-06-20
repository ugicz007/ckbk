-- Add macros column to cookbook_recipes table
ALTER TABLE public.cookbook_recipes 
ADD COLUMN IF NOT EXISTS macros JSONB DEFAULT '{"calories": null, "protein": null, "carbs": null, "fat": null}'::jsonb;
