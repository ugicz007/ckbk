-- Drop the previous select policy on cookbook_recipes
DROP POLICY IF EXISTS "Users can select recipes they have access to" ON public.cookbook_recipes;

-- Create updated select policy that checks owner_id and is_public directly to allow INSERT RETURNING to succeed,
-- falling back to the security definer function only for shared recipes.
CREATE POLICY "Users can select recipes they have access to"
ON public.cookbook_recipes
FOR SELECT
USING (
    owner_id = auth.uid() 
    OR is_public = TRUE 
    OR public.cookbook_has_recipe_access(id, auth.uid())
);
