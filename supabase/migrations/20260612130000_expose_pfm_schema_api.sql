-- Expose pfm schema via PostgREST (hosted Supabase Data API)
alter role authenticator set pgrst.db_schemas = 'public, graphql_public, pfm';
notify pgrst, 'reload config';
notify pgrst, 'reload schema';
