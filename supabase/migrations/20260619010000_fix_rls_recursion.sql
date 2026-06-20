-- Drop old policies on cookbook_recipes
DROP POLICY IF EXISTS "Users can select recipes they have access to" ON public.cookbook_recipes;
DROP POLICY IF EXISTS "Users can update recipes they have write access to" ON public.cookbook_recipes;

-- Drop old policies on cookbook_recipe_permissions
DROP POLICY IF EXISTS "Users can select permissions for accessible recipes" ON public.cookbook_recipe_permissions;
DROP POLICY IF EXISTS "Owners can modify permissions for their recipes" ON public.cookbook_recipe_permissions;

-- Create helper function to check recipe ownership without recursion
CREATE OR REPLACE FUNCTION public.cookbook_is_recipe_owner(recipe_uuid UUID, user_uuid UUID)
RETURNS BOOLEAN SECURITY DEFINER AS $$
BEGIN
    RETURN EXISTS (
        SELECT 1 FROM public.cookbook_recipes r
        WHERE r.id = recipe_uuid AND r.owner_id = user_uuid
    );
END;
$$ LANGUAGE plpgsql;

-- Create new policies for cookbook_recipes using security definer helpers to bypass recursion
CREATE POLICY "Users can select recipes they have access to"
ON public.cookbook_recipes
FOR SELECT
USING (
    public.cookbook_has_recipe_access(id, auth.uid())
);

CREATE POLICY "Users can update recipes they have write access to"
ON public.cookbook_recipes
FOR UPDATE
USING (
    public.cookbook_has_recipe_write_access(id, auth.uid())
)
WITH CHECK (
    public.cookbook_has_recipe_write_access(id, auth.uid())
);

-- Create new policies for cookbook_recipe_permissions
CREATE POLICY "Users can select permissions for accessible recipes"
ON public.cookbook_recipe_permissions
FOR SELECT
USING (
    user_id = auth.uid()
    OR public.cookbook_is_recipe_owner(recipe_id, auth.uid())
);

CREATE POLICY "Owners can modify permissions for their recipes"
ON public.cookbook_recipe_permissions
FOR ALL
USING (
    public.cookbook_is_recipe_owner(recipe_id, auth.uid())
)
WITH CHECK (
    public.cookbook_is_recipe_owner(recipe_id, auth.uid())
);
