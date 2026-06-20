-- ============================================================
-- PFM — initial schema
-- ============================================================

-- Extensions
create extension if not exists "pgcrypto";
create extension if not exists "uuid-ossp";

-- ============================================================
-- ENUMS
-- ============================================================

create type institution_enum as enum (
  'RB', 'CSOB', 'FIO', 'Revolut', 'Partners', 'DEGIRO',
  'Binance', 'Ledger', 'NN', 'manual'
);

create type account_kind_enum as enum (
  'bank', 'broker', 'exchange', 'wallet', 'pension', 'insurance', 'offline', 'cash'
);

create type sync_method_enum as enum (
  'gocardless', 'exchange_api', 'onchain', 'csv_import', 'manual'
);

create type holding_group_enum as enum (
  'Akcie', 'Crypto', 'Fiat', 'Komodity', 'Investice', 'Cash', 'Nemovitosti'
);

create type valuation_method_enum as enum (
  'live_api', 'manual', 'estimate', 'book'
);

create type valuation_confidence_enum as enum (
  'high', 'medium', 'low'
);

create type direction_enum as enum ('in', 'out');

create type transaction_source_enum as enum ('gocardless', 'import', 'manual');

create type contract_type_enum as enum (
  'pojisteni', 'hypoteka', 'sporeni', 'fixace', 'staking', 'other'
);

create type alert_kind_enum as enum (
  'price_drop', 'target_value', 'contract_date',
  'tax_test_unlock', 'restake', 'rebalance_drift'
);

create type alert_channel_enum as enum ('ntfy', 'email');

create type receivable_direction_enum as enum ('pohledavka', 'zavazek');

-- ============================================================
-- TABLES
-- ============================================================

-- accounts (zdroje / instituce)
create table accounts (
  id               uuid primary key default gen_random_uuid(),
  user_id          uuid not null references auth.users(id) on delete cascade,
  name             text not null,
  institution      institution_enum not null,
  kind             account_kind_enum not null,
  sync_method      sync_method_enum not null default 'manual',
  source_url       text,
  credentials_ref  text,
  last_synced_at   timestamptz,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now()
);

-- holdings (pozice / aktiva)
create table holdings (
  id                      uuid primary key default gen_random_uuid(),
  user_id                 uuid not null references auth.users(id) on delete cascade,
  account_id              uuid not null references accounts(id) on delete cascade,
  name                    text not null,
  "group"                 holding_group_enum not null,
  type                    text,
  value_orig              numeric(20,4),
  currency                char(3) not null default 'CZK',
  value_czk               numeric(20,4),
  valuation_method        valuation_method_enum not null default 'manual',
  valuation_confidence    valuation_confidence_enum not null default 'medium',
  last_valued_at          timestamptz,
  potential               smallint check (potential between 1 and 5),
  risk                    smallint check (risk between 1 and 5),
  liquidity               smallint check (liquidity between 1 and 5),
  target_weight           numeric(6,4) check (target_weight between 0 and 1),
  acquired_at             date,
  tax_test_months         int not null default 36,
  tax_test_end_at         date generated always as (
                            case when acquired_at is not null
                            then (acquired_at + make_interval(months => tax_test_months))::date
                            end
                          ) stored,
  locked_until            date,
  lock_note               text,
  monthly_cashflow        numeric(20,4),
  note                    text,
  recommendation          text,
  created_at              timestamptz not null default now(),
  updated_at              timestamptz not null default now()
);

-- holding_owners (syndikace / podíly)
create table holding_owners (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references auth.users(id) on delete cascade,
  holding_id  uuid not null references holdings(id) on delete cascade,
  owner_name  text not null,
  share       numeric(6,4) not null check (share between 0 and 1),
  amount_czk  numeric(20,4),
  created_at  timestamptz not null default now()
);

-- receivables (pohledávky / závazky)
create table receivables (
  id           uuid primary key default gen_random_uuid(),
  user_id      uuid not null references auth.users(id) on delete cascade,
  counterparty text not null,
  direction    receivable_direction_enum not null,
  amount_czk   numeric(20,4) not null,
  note         text,
  due_date     date,
  settled_at   timestamptz,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);

-- valuations (časová řada hodnot)
create table valuations (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references auth.users(id) on delete cascade,
  holding_id  uuid not null references holdings(id) on delete cascade,
  valued_at   timestamptz not null,
  value_czk   numeric(20,4) not null,
  source      text,
  created_at  timestamptz not null default now()
);

-- snapshots (měsíční fotka celku)
create table snapshots (
  id               uuid primary key default gen_random_uuid(),
  user_id          uuid not null references auth.users(id) on delete cascade,
  taken_at         timestamptz not null,
  total_czk        numeric(20,4) not null,
  total_liquid_czk numeric(20,4),
  total_locked_czk numeric(20,4),
  breakdown_json   jsonb,
  created_at       timestamptz not null default now()
);

-- categories (výdajové kategorie)
create table categories (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references auth.users(id) on delete cascade,
  parent_id   uuid references categories(id),
  name        text not null,
  rules_json  jsonb,
  created_at  timestamptz not null default now()
);

-- transactions (pohyby — banky/výdaje)
create table transactions (
  id               uuid primary key default gen_random_uuid(),
  user_id          uuid not null references auth.users(id) on delete cascade,
  account_id       uuid not null references accounts(id) on delete cascade,
  category_id      uuid references categories(id),
  booked_at        timestamptz not null,
  amount           numeric(20,4) not null,
  currency         char(3) not null default 'CZK',
  direction        direction_enum not null,
  counterparty     text,
  raw_description  text,
  source           transaction_source_enum not null default 'manual',
  dedup_hash       text unique,
  created_at       timestamptz not null default now()
);

-- contracts (smlouvy a termíny)
create table contracts (
  id                uuid primary key default gen_random_uuid(),
  user_id           uuid not null references auth.users(id) on delete cascade,
  linked_holding_id uuid references holdings(id),
  name              text not null,
  type              contract_type_enum not null,
  provider          text,
  key_date          date,
  recurrence        text,
  note              text,
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now()
);

-- alerts
create table alerts (
  id             uuid primary key default gen_random_uuid(),
  user_id        uuid not null references auth.users(id) on delete cascade,
  holding_id     uuid references holdings(id),
  contract_id    uuid references contracts(id),
  kind           alert_kind_enum not null,
  params_json    jsonb,
  channel        alert_channel_enum not null default 'ntfy',
  active         boolean not null default true,
  last_fired_at  timestamptz,
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now()
);

-- fx_rates (denní kurzy — sdílená tabulka)
create table fx_rates (
  id         uuid primary key default gen_random_uuid(),
  date       date not null,
  pair       char(7) not null,
  rate       numeric(20,6) not null,
  created_at timestamptz not null default now(),
  unique (date, pair)
);

-- ============================================================
-- INDEXES
-- ============================================================

create index on accounts (user_id);
create index on holdings (user_id);
create index on holdings (account_id);
create index on holdings (acquired_at);
create index on holding_owners (user_id);
create index on holding_owners (holding_id);
create index on receivables (user_id);
create index on valuations (user_id);
create index on valuations (holding_id);
create index on valuations (valued_at);
create index on snapshots (user_id);
create index on snapshots (taken_at);
create index on categories (user_id);
create index on categories (parent_id);
create index on transactions (user_id);
create index on transactions (account_id);
create index on transactions (booked_at);
create index on transactions (category_id);
create index on contracts (user_id);
create index on alerts (user_id);
create index on alerts (holding_id);
create index on alerts (contract_id);
create index on fx_rates (date);

-- ============================================================
-- RLS — default deny, vlastník vidí jen svoje řádky
-- ============================================================

alter table accounts        enable row level security;
alter table holdings         enable row level security;
alter table holding_owners   enable row level security;
alter table receivables      enable row level security;
alter table valuations       enable row level security;
alter table snapshots        enable row level security;
alter table categories       enable row level security;
alter table transactions     enable row level security;
alter table contracts        enable row level security;
alter table alerts           enable row level security;
alter table fx_rates         enable row level security;

-- accounts
create policy "accounts: owner select" on accounts for select using (user_id = auth.uid());
create policy "accounts: owner insert" on accounts for insert with check (user_id = auth.uid());
create policy "accounts: owner update" on accounts for update using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy "accounts: owner delete" on accounts for delete using (user_id = auth.uid());

-- holdings
create policy "holdings: owner select" on holdings for select using (user_id = auth.uid());
create policy "holdings: owner insert" on holdings for insert with check (user_id = auth.uid());
create policy "holdings: owner update" on holdings for update using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy "holdings: owner delete" on holdings for delete using (user_id = auth.uid());

-- holding_owners
create policy "holding_owners: owner select" on holding_owners for select using (user_id = auth.uid());
create policy "holding_owners: owner insert" on holding_owners for insert with check (user_id = auth.uid());
create policy "holding_owners: owner update" on holding_owners for update using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy "holding_owners: owner delete" on holding_owners for delete using (user_id = auth.uid());

-- receivables
create policy "receivables: owner select" on receivables for select using (user_id = auth.uid());
create policy "receivables: owner insert" on receivables for insert with check (user_id = auth.uid());
create policy "receivables: owner update" on receivables for update using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy "receivables: owner delete" on receivables for delete using (user_id = auth.uid());

-- valuations
create policy "valuations: owner select" on valuations for select using (user_id = auth.uid());
create policy "valuations: owner insert" on valuations for insert with check (user_id = auth.uid());
create policy "valuations: owner update" on valuations for update using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy "valuations: owner delete" on valuations for delete using (user_id = auth.uid());

-- snapshots
create policy "snapshots: owner select" on snapshots for select using (user_id = auth.uid());
create policy "snapshots: owner insert" on snapshots for insert with check (user_id = auth.uid());
create policy "snapshots: owner update" on snapshots for update using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy "snapshots: owner delete" on snapshots for delete using (user_id = auth.uid());

-- categories
create policy "categories: owner select" on categories for select using (user_id = auth.uid());
create policy "categories: owner insert" on categories for insert with check (user_id = auth.uid());
create policy "categories: owner update" on categories for update using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy "categories: owner delete" on categories for delete using (user_id = auth.uid());

-- transactions
create policy "transactions: owner select" on transactions for select using (user_id = auth.uid());
create policy "transactions: owner insert" on transactions for insert with check (user_id = auth.uid());
create policy "transactions: owner update" on transactions for update using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy "transactions: owner delete" on transactions for delete using (user_id = auth.uid());

-- contracts
create policy "contracts: owner select" on contracts for select using (user_id = auth.uid());
create policy "contracts: owner insert" on contracts for insert with check (user_id = auth.uid());
create policy "contracts: owner update" on contracts for update using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy "contracts: owner delete" on contracts for delete using (user_id = auth.uid());

-- alerts
create policy "alerts: owner select" on alerts for select using (user_id = auth.uid());
create policy "alerts: owner insert" on alerts for insert with check (user_id = auth.uid());
create policy "alerts: owner update" on alerts for update using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy "alerts: owner delete" on alerts for delete using (user_id = auth.uid());

-- fx_rates: čte kdokoliv přihlášený, zapisuje jen service_role
create policy "fx_rates: authenticated read" on fx_rates for select using (auth.role() = 'authenticated');
create policy "fx_rates: service insert"     on fx_rates for insert with check (auth.role() = 'service_role');
create policy "fx_rates: service update"     on fx_rates for update using (auth.role() = 'service_role');
