-- Portfolio import data was loaded under dev seed user; reassign to production Google login.
DO $$
DECLARE
  old_id uuid := '00000000-0000-0000-0000-000000000001';
  new_id uuid := '0d27e93e-9a7f-4a0a-9189-c8a35fe2c5a6';
BEGIN
  UPDATE pfm.accounts SET user_id = new_id WHERE user_id = old_id;
  UPDATE pfm.holdings SET user_id = new_id WHERE user_id = old_id;
  UPDATE pfm.holding_owners SET user_id = new_id WHERE user_id = old_id;
  UPDATE pfm.receivables SET user_id = new_id WHERE user_id = old_id;
  UPDATE pfm.valuations SET user_id = new_id WHERE user_id = old_id;
  UPDATE pfm.snapshots SET user_id = new_id WHERE user_id = old_id;
  UPDATE pfm.categories SET user_id = new_id WHERE user_id = old_id;
  UPDATE pfm.transactions SET user_id = new_id WHERE user_id = old_id;
  UPDATE pfm.contracts SET user_id = new_id WHERE user_id = old_id;
  UPDATE pfm.alerts SET user_id = new_id WHERE user_id = old_id;
  UPDATE pfm.holding_cashflows SET user_id = new_id WHERE user_id = old_id;
END $$;
