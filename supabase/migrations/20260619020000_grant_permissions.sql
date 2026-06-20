-- Grant permissions on cookbook tables to authenticated, anon, and service_role
GRANT ALL ON TABLE public.cookbook_recipes TO authenticated, anon, service_role;
GRANT ALL ON TABLE public.cookbook_recipe_permissions TO authenticated, anon, service_role;
