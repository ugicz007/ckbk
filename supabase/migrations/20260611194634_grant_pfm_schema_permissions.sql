-- Supabase potřebuje explicitní GRANT pro custom schémata
-- anon: čtení veřejných dat (fx_rates), authenticated: plný přístup (omezený RLS)

grant usage on schema pfm to anon, authenticated, service_role;

grant all on all tables    in schema pfm to authenticated, service_role;
grant all on all sequences in schema pfm to authenticated, service_role;
grant select on all tables in schema pfm to anon;

-- Budoucí tabulky ve schématu pfm zdědí stejná práva
alter default privileges in schema pfm
  grant all on tables    to authenticated, service_role;
alter default privileges in schema pfm
  grant all on sequences to authenticated, service_role;
alter default privileges in schema pfm
  grant select on tables to anon;
