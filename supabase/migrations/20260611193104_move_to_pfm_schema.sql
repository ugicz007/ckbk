-- Přesun všech PFM tabulek z public do schématu pfm

create schema if not exists pfm;

-- Tabulky (nejdřív bez FK, pak závislé)
alter table public.fx_rates        set schema pfm;
alter table public.categories      set schema pfm;
alter table public.accounts        set schema pfm;
alter table public.snapshots       set schema pfm;
alter table public.receivables     set schema pfm;
alter table public.holdings        set schema pfm;
alter table public.holding_owners  set schema pfm;
alter table public.valuations      set schema pfm;
alter table public.contracts       set schema pfm;
alter table public.alerts          set schema pfm;
alter table public.transactions    set schema pfm;

-- Enumy
alter type public.institution_enum           set schema pfm;
alter type public.account_kind_enum          set schema pfm;
alter type public.sync_method_enum           set schema pfm;
alter type public.holding_group_enum         set schema pfm;
alter type public.valuation_method_enum      set schema pfm;
alter type public.valuation_confidence_enum  set schema pfm;
alter type public.direction_enum             set schema pfm;
alter type public.transaction_source_enum    set schema pfm;
alter type public.contract_type_enum         set schema pfm;
alter type public.alert_kind_enum            set schema pfm;
alter type public.alert_channel_enum         set schema pfm;
alter type public.receivable_direction_enum  set schema pfm;
