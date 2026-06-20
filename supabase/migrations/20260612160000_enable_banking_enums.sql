-- Migration: add 'enable_banking' to institution_enum, sync_method_enum, transaction_source_enum
-- Branch: feature/enablebanking-banks

BEGIN;

-- institution_enum
ALTER TYPE pfm.institution_enum ADD VALUE IF NOT EXISTS 'enable_banking';

-- sync_method_enum
ALTER TYPE pfm.sync_method_enum ADD VALUE IF NOT EXISTS 'enable_banking';

-- transaction_source_enum
ALTER TYPE pfm.transaction_source_enum ADD VALUE IF NOT EXISTS 'enable_banking';

COMMIT;
