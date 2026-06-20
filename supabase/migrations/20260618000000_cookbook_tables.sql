-- Create cookbook_recipes table
CREATE TABLE IF NOT EXISTS public.cookbook_recipes (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    title TEXT NOT NULL,
    description TEXT,
    servings_default INTEGER DEFAULT 4,
    servings_unit TEXT DEFAULT 'porcí',
    prep_time_minutes INTEGER,
    cook_time_minutes INTEGER,
    total_time_minutes INTEGER,
    difficulty TEXT DEFAULT 'medium' CHECK (difficulty IN ('easy', 'medium', 'hard')),
    categories TEXT[] DEFAULT '{}',
    ingredients JSONB DEFAULT '[]'::jsonb,
    instructions JSONB DEFAULT '[]'::jsonb,
    media JSONB DEFAULT '{"cover_image": null, "gallery": [], "videos": []}'::jsonb,
    source JSONB DEFAULT '{"type": "manual", "url": null, "raw_input_text": null}'::jsonb,
    owner_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    is_public BOOLEAN DEFAULT FALSE,
    created_at TIMESTAMPTZ DEFAULT now(),
    updated_at TIMESTAMPTZ DEFAULT now()
);

-- Create cookbook_recipe_permissions table
CREATE TABLE IF NOT EXISTS public.cookbook_recipe_permissions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    recipe_id UUID NOT NULL REFERENCES public.cookbook_recipes(id) ON DELETE CASCADE,
    user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    permission_level TEXT NOT NULL CHECK (permission_level IN ('reader', 'editor')),
    created_at TIMESTAMPTZ DEFAULT now(),
    UNIQUE (recipe_id, user_id)
);

-- Enable RLS
ALTER TABLE public.cookbook_recipes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.cookbook_recipe_permissions ENABLE ROW LEVEL SECURITY;

-- Helper functions to check permissions
CREATE OR REPLACE FUNCTION public.cookbook_has_recipe_access(recipe_uuid UUID, user_uuid UUID)
RETURNS BOOLEAN SECURITY DEFINER AS $$
BEGIN
    RETURN EXISTS (
        SELECT 1 FROM public.cookbook_recipes r
        WHERE r.id = recipe_uuid AND (
            r.owner_id = user_uuid 
            OR r.is_public = TRUE
            OR EXISTS (
                SELECT 1 FROM public.cookbook_recipe_permissions p
                WHERE p.recipe_id = recipe_uuid AND p.user_id = user_uuid
            )
        )
    );
END;
$$ LANGUAGE plpgsql;

CREATE OR REPLACE FUNCTION public.cookbook_has_recipe_write_access(recipe_uuid UUID, user_uuid UUID)
RETURNS BOOLEAN SECURITY DEFINER AS $$
BEGIN
    RETURN EXISTS (
        SELECT 1 FROM public.cookbook_recipes r
        WHERE r.id = recipe_uuid AND (
            r.owner_id = user_uuid 
            OR EXISTS (
                SELECT 1 FROM public.cookbook_recipe_permissions p
                WHERE p.recipe_id = recipe_uuid AND p.user_id = user_uuid AND p.permission_level = 'editor'
            )
        )
    );
END;
$$ LANGUAGE plpgsql;

-- Policies for cookbook_recipes

CREATE POLICY "Users can select recipes they have access to"
ON public.cookbook_recipes
FOR SELECT
USING (
    owner_id = auth.uid() 
    OR is_public = TRUE 
    OR EXISTS (
        SELECT 1 FROM public.cookbook_recipe_permissions p
        WHERE p.recipe_id = id AND p.user_id = auth.uid()
    )
);

CREATE POLICY "Users can insert recipes they own"
ON public.cookbook_recipes
FOR INSERT
WITH CHECK (
    owner_id = auth.uid()
);

CREATE POLICY "Users can update recipes they have write access to"
ON public.cookbook_recipes
FOR UPDATE
USING (
    owner_id = auth.uid() 
    OR EXISTS (
        SELECT 1 FROM public.cookbook_recipe_permissions p
        WHERE p.recipe_id = id AND p.user_id = auth.uid() AND p.permission_level = 'editor'
    )
)
WITH CHECK (
    owner_id = auth.uid() 
    OR EXISTS (
        SELECT 1 FROM public.cookbook_recipe_permissions p
        WHERE p.recipe_id = id AND p.user_id = auth.uid() AND p.permission_level = 'editor'
    )
);

CREATE POLICY "Users can delete recipes they own"
ON public.cookbook_recipes
FOR DELETE
USING (
    owner_id = auth.uid()
);

-- Policies for cookbook_recipe_permissions

CREATE POLICY "Users can select permissions for accessible recipes"
ON public.cookbook_recipe_permissions
FOR SELECT
USING (
    EXISTS (
        SELECT 1 FROM public.cookbook_recipes r
        WHERE r.id = recipe_id AND (r.owner_id = auth.uid() OR r.is_public = TRUE)
    )
    OR user_id = auth.uid()
);

CREATE POLICY "Owners can modify permissions for their recipes"
ON public.cookbook_recipe_permissions
FOR ALL
USING (
    EXISTS (
        SELECT 1 FROM public.cookbook_recipes r
        WHERE r.id = recipe_id AND r.owner_id = auth.uid()
    )
)
WITH CHECK (
    EXISTS (
        SELECT 1 FROM public.cookbook_recipes r
        WHERE r.id = recipe_id AND r.owner_id = auth.uid()
    )
);
