-- Seed: dev Enable Banking sandbox account
-- Only for local development — real credentials come from OAuth flow.

BEGIN;

-- Insert sandbox account for dev user (noop in prod since user_id won't exist)
-- Replace <DEV_USER_ID> with your local Supabase dev user UUID when testing.
DO $$
DECLARE
  v_user_id uuid;
BEGIN
  -- Try to find the first user in auth.users (dev only)
  SELECT id INTO v_user_id FROM auth.users LIMIT 1;
  IF v_user_id IS NULL THEN
    RAISE NOTICE 'No users found — skipping EB sandbox seed';
    RETURN;
  END IF;

  INSERT INTO pfm.accounts (
    user_id,
    institution,
    kind,
    name,
    sync_method,
    source_url,
    credentials_ref
  ) VALUES (
    v_user_id,
    'enable_banking',
    'bank',
    'Sandbox EB Account',
    'enable_banking',
    'https://enablebanking.com',
    'SANDBOX_PLACEHOLDER_REPLACE_WITH_REAL_OAUTH'
  )
  ON CONFLICT DO NOTHING;

  RAISE NOTICE 'EB sandbox account seeded for user %', v_user_id;
END;
$$;

COMMIT;
