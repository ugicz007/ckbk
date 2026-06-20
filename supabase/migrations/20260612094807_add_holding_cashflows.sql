-- Datované cashflow série per holding pro XIRR
-- Vklady/výběry do/z konkrétní pozice, mapuje se na holdings

create table pfm.holding_cashflows (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  holding_id uuid not null references pfm.holdings(id) on delete cascade,
  flow_at date not null,
  amount_czk numeric(20,4) not null,
  -- znaménko: + = vklad/nákup (cash in), − = výběr/prodej (cash out)
  -- z pohledu XIRR: investorovi jde peníze z kapsy (negative CF), vybírá do kapsy (positive CF)
  kind text not null default 'contribution',
  -- contribution = pravidelný/jednorázový vklad
  -- withdrawal = výběr/prodej
  -- fee = poplatek (záporný amount)
  -- dividend = výnos/dividenda (kladný, na výstupu z pozice, ale reinvestovaný)
  note text,
  created_at timestamptz not null default now()
);

-- RLS: vlastník vidí jen svoje cashflow
alter table pfm.holding_cashflows enable row level security;
create policy "owner select"  on pfm.holding_cashflows for select  using (user_id = auth.uid());
create policy "owner insert"  on pfm.holding_cashflows for insert  with check (user_id = auth.uid());
create policy "owner update"  on pfm.holding_cashflows for update  using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy "owner delete"  on pfm.holding_cashflows for delete  using (user_id = auth.uid());

-- Indexy
create index on pfm.holding_cashflows (user_id);
create index on pfm.holding_cashflows (holding_id);
create index on pfm.holding_cashflows (flow_at);
create index on pfm.holding_cashflows (holding_id, flow_at);
