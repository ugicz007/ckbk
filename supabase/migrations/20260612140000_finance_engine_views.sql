-- ============================================================
-- PFM — Finance Engine Views & Functions (vlna 3)
-- ============================================================
-- Idempotent: vše je CREATE OR REPLACE / DROP IF EXISTS + CREATE
-- ============================================================

-- ------------------------------------------------------------
-- 1. HELPERS — FX utility
-- ------------------------------------------------------------

-- Vrátí aktuální (nejnovější) FX kurz pro daný pár nebo NULL
create or replace function pfm.fx_latest(p_pair char(7))
  returns numeric
  language sql
  stable
  security definer
as $$
  select rate
  from   pfm.fx_rates
  where  pair = p_pair
  order  by date desc
  limit  1;
$$;

-- Vrátí datum nejnovějšího FX kurzu pro daný pár
create or replace function pfm.fx_latest_date(p_pair char(7))
  returns date
  language sql
  stable
  security definer
as $$
  select date
  from   pfm.fx_rates
  where  pair = p_pair
  order  by date desc
  limit  1;
$$;

-- ------------------------------------------------------------
-- 2. XIRR — Newton-Raphson iterace (money-weighted return)
-- ------------------------------------------------------------
-- cashflows: pole (amount, date) — záporné = investice, kladné = výnos/prodej
-- guess: počáteční odhad (default 0.1 = 10 % p.a.)
-- max_iter: max. iterací Newton-Raphson
-- tolerance: konvergenční kritérium

create or replace function pfm.xirr(
  cashflows   jsonb,          -- [{"amount": -1000, "date": "2024-01-01"}, ...]
  guess       double precision default 0.1,
  max_iter    int              default 100,
  tolerance   double precision default 1e-7
)
  returns double precision
  language plpgsql
  immutable
  security definer
as $$
declare
  rate    double precision := guess;
  rate_new double precision;
  f       double precision;
  f_prime double precision;
  cf      jsonb;
  amount  double precision;
  dt      date;
  t       double precision;  -- roky od první platby
  d0      date;
  i       int := 0;
begin
  -- Validace: musí existovat alespoň 2 cashflows
  if jsonb_array_length(cashflows) < 2 then
    return null;
  end if;

  -- Datum první platby jako base
  d0 := (cashflows->0->>'date')::date;

  loop
    f       := 0;
    f_prime := 0;

    for cf in select * from jsonb_array_elements(cashflows) loop
      amount := (cf->>'amount')::double precision;
      dt     := (cf->>'date')::date;
      t      := (dt - d0)::double precision / 365.25;

      -- Zamezení dělení nulou / záporné základny
      if (1.0 + rate) = 0 then
        return null;
      end if;

      f       := f       + amount / power(1.0 + rate, t);
      f_prime := f_prime - amount * t / power(1.0 + rate, t + 1.0);
    end loop;

    -- Konvergence
    if abs(f_prime) < 1e-12 then
      return null;  -- singularita
    end if;

    rate_new := rate - f / f_prime;

    if abs(rate_new - rate) < tolerance then
      return rate_new;
    end if;

    rate := rate_new;
    i    := i + 1;

    exit when i >= max_iter;
  end loop;

  -- Nekonvergovalo — vrátíme poslední odhad (NULL = lepší signál chyby)
  return null;
end;
$$;

comment on function pfm.xirr(jsonb, double precision, int, double precision) is
  'XIRR — money-weighted return rate. cashflows: JSON array of {amount, date}.
   Záporné amount = výdaj (koupě), kladné = příjem (prodej/dividenda). Vrátí p.a. rate nebo NULL.';

-- ------------------------------------------------------------
-- 3. v_holdings_czk — Valuace s FX reconciliation
-- ------------------------------------------------------------
-- Sloupce:
--   value_czk_fx       = value_orig × fx (přepočtená hodnota)
--   value_czk_stored   = uložená hodnota v DB
--   fx_diff_abs/pct    = rozdíl (pro alert při > 1 %)
--   fx_rate_used       = použitý kurz
--   fx_rate_date       = datum kurzu
--   fx_stale           = true pokud kurz starší 3 dny
--   valuation_stale    = true pokud last_valued_at starší 2 dny (live_api)

drop view if exists pfm.v_holdings_czk cascade;

create or replace view pfm.v_holdings_czk as
with fx as (
  -- Nejnovější kurz pro každý pár
  select distinct on (pair)
    pair,
    rate,
    date as rate_date
  from pfm.fx_rates
  order by pair, date desc
)
select
  h.id,
  h.user_id,
  h.account_id,
  h.name,
  h."group",
  h.type,
  h.currency,
  h.value_orig,
  h.value_czk                                            as value_czk_stored,

  -- FX přepočet: CZK holdings mají rate=1
  case
    when h.currency = 'CZK' then h.value_orig
    when fx.rate is not null then round(h.value_orig * fx.rate, 4)
    else null
  end                                                    as value_czk_fx,

  -- Použitý kurz
  case when h.currency = 'CZK' then 1.0 else fx.rate end  as fx_rate_used,
  fx.rate_date                                           as fx_rate_date,
  h.currency || '/CZK'                                   as fx_pair,

  -- Staleness: FX starší 3 dny → stale
  case
    when h.currency = 'CZK' then false
    when fx.rate_date is null then true
    when fx.rate_date < current_date - interval '3 days' then true
    else false
  end                                                    as fx_stale,

  -- Valuace stale: live_api bez aktualizace 2 dny, jiné metody 30 dní
  case
    when h.valuation_method = 'live_api'
         and (h.last_valued_at is null or h.last_valued_at < now() - interval '2 days')
         then true
    when h.valuation_method != 'live_api'
         and (h.last_valued_at is null or h.last_valued_at < now() - interval '30 days')
         then true
    else false
  end                                                    as valuation_stale,

  h.valuation_method,
  h.valuation_confidence,
  h.last_valued_at,

  -- Absolutní a relativní FX rozdíl (stored vs. přepočtená)
  case
    when h.currency = 'CZK' then 0
    when fx.rate is null     then null
    else round(abs(h.value_orig * fx.rate - coalesce(h.value_czk, 0)), 4)
  end                                                    as fx_diff_abs,

  case
    when h.currency = 'CZK' then 0
    when fx.rate is null     then null
    when coalesce(h.value_czk, 0) = 0 then null
    else round(
      abs(h.value_orig * fx.rate - h.value_czk) / nullif(h.value_czk, 0) * 100,
      4
    )
  end                                                    as fx_diff_pct,

  -- Metriky
  h.liquidity,
  h.risk,
  h.potential,
  h.target_weight,
  h.acquired_at,
  h.tax_test_months,
  h.tax_test_end_at,
  h.locked_until,
  h.lock_note,
  h.monthly_cashflow,
  h.ticker,
  h.quantity,
  h.note

from pfm.holdings h
left join fx on fx.pair = h.currency || '/CZK'
          and h.currency != 'CZK';

comment on view pfm.v_holdings_czk is
  'Holdings s FX přepočtem a staleness flags. fx_diff_pct > 1 signalizuje nutnost recalkulace.';

-- ------------------------------------------------------------
-- 4. v_net_worth — Celková čistá hodnota portfolia
-- ------------------------------------------------------------
-- Segmentace: liquid (likvidita 4-5), semi (2-3), locked (1) + locked_until
-- Zahrnuje: holdings + receivables (pohledávky jako aktiva)

drop view if exists pfm.v_net_worth cascade;

create or replace view pfm.v_net_worth as
with base as (
  select
    h.user_id,
    -- Preferuj FX-přepočtenou hodnotu, fallback na stored
    coalesce(
      case when h.currency != 'CZK' then (
        select round(h.value_orig * f.rate, 4)
        from pfm.fx_rates f
        where f.pair = h.currency || '/CZK'
        order by f.date desc
        limit 1
      ) end,
      h.value_czk
    )                                as value_czk,
    h.liquidity,
    h.locked_until
  from pfm.holdings h
  where h.value_czk is not null or h.value_orig is not null
),
receivables_net as (
  -- Pohledávky = aktiva (+), závazky = pasiva (-)
  select
    user_id,
    sum(case direction when 'pohledavka' then amount_czk else -amount_czk end) as net_czk
  from pfm.receivables
  where settled_at is null
  group by user_id
)
select
  b.user_id,

  -- Celkové portfolio (holdings)
  coalesce(sum(b.value_czk), 0)                                     as total_holdings_czk,

  -- Likvidní jádro: liquidity 4-5 a nezamčeno
  coalesce(sum(b.value_czk) filter (
    where b.liquidity >= 4
      and (b.locked_until is null or b.locked_until <= current_date)
  ), 0)                                                              as liquid_czk,

  -- Semi-likvidní: liquidity 2-3
  coalesce(sum(b.value_czk) filter (
    where b.liquidity between 2 and 3
  ), 0)                                                              as semi_liquid_czk,

  -- Vázané: liquidity 1 nebo locked_until v budoucnosti
  coalesce(sum(b.value_czk) filter (
    where b.liquidity = 1
       or (b.locked_until is not null and b.locked_until > current_date)
  ), 0)                                                              as locked_czk,

  -- Pohledávky netto
  coalesce(r.net_czk, 0)                                            as receivables_net_czk,

  -- Net worth = holdings + pohledávky
  coalesce(sum(b.value_czk), 0) + coalesce(r.net_czk, 0)           as net_worth_czk,

  -- Likviditní poměr (liquid / total)
  case
    when coalesce(sum(b.value_czk), 0) = 0 then null
    else round(
      coalesce(sum(b.value_czk) filter (
        where b.liquidity >= 4
          and (b.locked_until is null or b.locked_until <= current_date)
      ), 0)
      / sum(b.value_czk) * 100,
      2
    )
  end                                                                as liquid_pct

from base b
left join receivables_net r using (user_id)
group by b.user_id, r.net_czk;

comment on view pfm.v_net_worth is
  'Net worth per user: total / liquid / semi_liquid / locked + receivables.';

-- ------------------------------------------------------------
-- 5. v_allocation — Alokace portfolia
-- ------------------------------------------------------------

drop view if exists pfm.v_allocation cascade;

create or replace view pfm.v_allocation as
with totals as (
  select user_id, sum(value_czk) as total_czk
  from pfm.holdings
  where value_czk is not null
  group by user_id
),
by_group as (
  select
    h.user_id,
    h."group"::text         as dimension_key,
    'group'::text           as dimension,
    sum(h.value_czk)        as value_czk,
    count(*)                as holding_count
  from pfm.holdings h
  where h.value_czk is not null
  group by h.user_id, h."group"
),
by_currency as (
  select
    h.user_id,
    h.currency              as dimension_key,
    'currency'::text        as dimension,
    sum(h.value_czk)        as value_czk,
    count(*)                as holding_count
  from pfm.holdings h
  where h.value_czk is not null
  group by h.user_id, h.currency
),
by_liquidity as (
  select
    h.user_id,
    h.liquidity::text       as dimension_key,
    'liquidity'::text       as dimension,
    sum(h.value_czk)        as value_czk,
    count(*)                as holding_count
  from pfm.holdings h
  where h.value_czk is not null
    and h.liquidity is not null
  group by h.user_id, h.liquidity
),
all_dims as (
  select * from by_group
  union all
  select * from by_currency
  union all
  select * from by_liquidity
)
select
  a.user_id,
  a.dimension,
  a.dimension_key,
  round(a.value_czk, 4)                                             as value_czk,
  a.holding_count,
  round(a.value_czk / nullif(t.total_czk, 0) * 100, 4)            as pct_of_total
from all_dims a
join totals t using (user_id)
order by a.user_id, a.dimension, a.value_czk desc;

comment on view pfm.v_allocation is
  'Alokace portfolia — 3 dimenze: group, currency, liquidity. pct_of_total = % z celku.';

-- ------------------------------------------------------------
-- 6. v_drift — Aktuální vs. cílová váha (rebalancování)
-- ------------------------------------------------------------

drop view if exists pfm.v_drift cascade;

create or replace view pfm.v_drift as
with totals as (
  select user_id, sum(value_czk) as total_czk
  from pfm.holdings
  where value_czk is not null
  group by user_id
)
select
  h.id,
  h.user_id,
  h.name,
  h."group",
  h.currency,
  h.value_czk,
  h.target_weight,
  t.total_czk,

  -- Aktuální váha
  round(h.value_czk / nullif(t.total_czk, 0), 6)                   as actual_weight,

  -- Drift = actual - target (kladné = nadváha, záporné = podváha)
  case
    when h.target_weight is null then null
    else round(h.value_czk / nullif(t.total_czk, 0) - h.target_weight, 6)
  end                                                                as drift,

  -- Drift v % bodech (pro UI)
  case
    when h.target_weight is null then null
    else round((h.value_czk / nullif(t.total_czk, 0) - h.target_weight) * 100, 4)
  end                                                                as drift_pct_points,

  -- Kolik Kč prodat (+) nebo koupit (-) pro rebalancování
  case
    when h.target_weight is null then null
    else round(
      (h.value_czk / nullif(t.total_czk, 0) - h.target_weight) * t.total_czk,
      4
    )
  end                                                                as rebalance_czk,

  -- Flag: drift > 5 % bodů = rebalancovat
  case
    when h.target_weight is null then false
    when abs(h.value_czk / nullif(t.total_czk, 0) - h.target_weight) > 0.05 then true
    else false
  end                                                                as needs_rebalance

from pfm.holdings h
join totals t using (user_id)
where h.value_czk is not null;

comment on view pfm.v_drift is
  'Drift aktuální váhy vůči target_weight. needs_rebalance = true pokud drift > 5 % bodů.';

-- ------------------------------------------------------------
-- 7. v_concentration — Koncentrace portfolia (top N, HHI)
-- ------------------------------------------------------------

drop view if exists pfm.v_concentration cascade;

create or replace view pfm.v_concentration as
with totals as (
  select user_id, sum(value_czk) as total_czk
  from pfm.holdings
  where value_czk is not null
  group by user_id
),
weights as (
  select
    h.id,
    h.user_id,
    h.name,
    h."group",
    h.value_czk,
    t.total_czk,
    round(h.value_czk / nullif(t.total_czk, 0), 6) as w,
    rank() over (partition by h.user_id order by h.value_czk desc) as rank_desc
  from pfm.holdings h
  join totals t using (user_id)
  where h.value_czk is not null
)
select
  w.user_id,
  w.id                                                               as holding_id,
  w.name,
  w."group",
  w.value_czk,
  w.total_czk,
  w.w                                                                as weight,
  w.rank_desc,

  -- Top-1 / Top-3 / Top-5 flag
  w.rank_desc <= 1                                                   as is_top1,
  w.rank_desc <= 3                                                   as is_top3,
  w.rank_desc <= 5                                                   as is_top5,

  -- HHI pro celé portfolio (součet w^2 všech holdings uživatele)
  round(
    (select sum(power(h2.value_czk / nullif(t2.total_czk, 0), 2))
     from pfm.holdings h2
     join totals t2 on t2.user_id = h2.user_id
     where h2.user_id = w.user_id
       and h2.value_czk is not null),
    6
  )                                                                  as hhi,

  -- Effective N = 1/HHI
  round(
    1.0 / nullif(
      (select sum(power(h2.value_czk / nullif(t2.total_czk, 0), 2))
       from pfm.holdings h2
       join totals t2 on t2.user_id = h2.user_id
       where h2.user_id = w.user_id
         and h2.value_czk is not null),
      0
    ),
    2
  )                                                                  as effective_n

from weights w;

comment on view pfm.v_concentration is
  'Koncentrace portfolia: top pozice, váhy, HHI index, effective N (1/HHI).
   HHI > 0.25 = vysoká koncentrace. Effective N = ekvivalentní počet stejně velkých pozic.';

-- ------------------------------------------------------------
-- 8. v_liquidity_ladder — Likviditní žebřík
-- ------------------------------------------------------------
-- T+0    : liquidity=5 (okamžitě dostupné, hotovost/banky)
-- T+7    : liquidity=4 (týden — akcie na burze, Revolut)
-- T+30   : liquidity=3 (měsíc — p2p, podílové fondy)
-- T+90+  : liquidity=2 (kvartál — DIP, penze v akumulaci)
-- Vázané : liquidity=1 nebo locked_until v budoucnosti

drop view if exists pfm.v_liquidity_ladder cascade;

create or replace view pfm.v_liquidity_ladder as
with base as (
  select
    h.user_id,
    h.value_czk,
    h.liquidity,
    h.locked_until,
    -- Reklasifikace: pokud je locked_until v budoucnosti, přesuň do "vázané"
    case
      when h.locked_until is not null and h.locked_until > current_date then 'locked'
      when h.liquidity = 5 then 't0'
      when h.liquidity = 4 then 't7'
      when h.liquidity = 3 then 't30'
      when h.liquidity = 2 then 't90plus'
      when h.liquidity = 1 then 'locked'
      else 'unknown'
    end as bucket
  from pfm.holdings h
  where h.value_czk is not null
)
select
  user_id,

  coalesce(sum(value_czk) filter (where bucket = 't0'),      0)    as t0_czk,
  coalesce(sum(value_czk) filter (where bucket = 't7'),      0)    as t7_czk,
  coalesce(sum(value_czk) filter (where bucket = 't30'),     0)    as t30_czk,
  coalesce(sum(value_czk) filter (where bucket = 't90plus'), 0)    as t90plus_czk,
  coalesce(sum(value_czk) filter (where bucket = 'locked'),  0)    as locked_czk,
  coalesce(sum(value_czk) filter (where bucket = 'unknown'), 0)    as unknown_czk,
  coalesce(sum(value_czk), 0)                                       as total_czk,

  -- Kumulativní: "dostanu do T+7"
  coalesce(sum(value_czk) filter (where bucket in ('t0','t7')),           0) as cum_t7_czk,
  coalesce(sum(value_czk) filter (where bucket in ('t0','t7','t30')),     0) as cum_t30_czk,
  coalesce(sum(value_czk) filter (where bucket in ('t0','t7','t30','t90plus')), 0) as cum_t90plus_czk,

  -- Procentní rozložení
  round(coalesce(sum(value_czk) filter (where bucket = 't0'), 0)     / nullif(sum(value_czk),0)*100, 2) as t0_pct,
  round(coalesce(sum(value_czk) filter (where bucket = 't7'), 0)     / nullif(sum(value_czk),0)*100, 2) as t7_pct,
  round(coalesce(sum(value_czk) filter (where bucket = 't30'), 0)    / nullif(sum(value_czk),0)*100, 2) as t30_pct,
  round(coalesce(sum(value_czk) filter (where bucket = 't90plus'), 0)/ nullif(sum(value_czk),0)*100, 2) as t90plus_pct,
  round(coalesce(sum(value_czk) filter (where bucket = 'locked'), 0) / nullif(sum(value_czk),0)*100, 2) as locked_pct

from base
group by user_id;

comment on view pfm.v_liquidity_ladder is
  'Likviditní žebřík: T+0/T+7/T+30/T+90+/vázané. Bucket podle liquidity skóre.
   locked_until > dnes přesune do vázaných bez ohledu na liquidity.';

-- ------------------------------------------------------------
-- 9. v_tax_test — Daňový test pro holdings (časový test)
-- ------------------------------------------------------------
-- CZ legislativa (default):
--   Cenné papíry: 3 roky (36 měsíců) → tax_test_months=36
--   Krypto: 3 roky (zákon 2025) → tax_test_months=36
--   Limitní hodnota: zákon zrušil limit od 2025
-- Parametry jsou uloženy přímo v holdings.tax_test_months

drop view if exists pfm.v_tax_test cascade;

create or replace view pfm.v_tax_test as
select
  h.id,
  h.user_id,
  h.name,
  h."group",
  h.value_czk,
  h.acquired_at,
  h.tax_test_months,
  h.tax_test_end_at,
  h.locked_until,

  -- Dní zbývá do konce časového testu
  case
    when h.tax_test_end_at is null then null
    else greatest(0, (h.tax_test_end_at - current_date)::int)
  end                                                                as days_until_tax_free,

  -- Prošlo časovým testem?
  case
    when h.tax_test_end_at is null then null
    when h.tax_test_end_at <= current_date then true
    else false
  end                                                                as tax_test_passed,

  -- Kolik procent pozice prošlo testem (0 nebo 100 — v budoucnu pro tranšové nákupy)
  case
    when h.tax_test_end_at is null then null
    when h.tax_test_end_at <= current_date then 100.0
    else 0.0
  end                                                                as tax_free_pct,

  -- Objem který lze dnes prodat osvobozeně (Kč)
  case
    when h.tax_test_end_at is null then null
    when h.tax_test_end_at <= current_date then h.value_czk
    else 0
  end                                                                as tax_free_czk,

  -- Objem stále zdanitelný
  case
    when h.tax_test_end_at is null then h.value_czk
    when h.tax_test_end_at <= current_date then 0
    else h.value_czk
  end                                                                as taxable_czk,

  -- Zamčeno (locked_until) — nemůže se prodat bez ohledu na daňový test
  case
    when h.locked_until is not null and h.locked_until > current_date then true
    else false
  end                                                                as is_locked,

  -- Datum kdy lze prodat: max(tax_test_end_at, locked_until)
  greatest(h.tax_test_end_at, h.locked_until)                      as earliest_sell_date

from pfm.holdings h
where h.value_czk is not null;

comment on view pfm.v_tax_test is
  'Daňový časový test per holding. tax_free_czk = objem osvobozený od daně z příjmu.
   POZOR: Zákon § 4 odst. 1 písm. w) ZDP — parametry ověřit s daňovým poradcem.
   Default: 36 měsíců pro CP i krypto (od 2025). locked_until řešen zvlášť.';

-- ------------------------------------------------------------
-- 10. XIRR per holding — funkce pro výpočet z valuations
-- ------------------------------------------------------------
-- Sestaví cashflow z valuations (point-in-time hodnoty) a vrátí XIRR
-- Interpretace: první valuation = "investice", poslední = "hodnota dnes"

create or replace function pfm.holding_xirr(
  p_holding_id uuid,
  p_user_id    uuid
)
  returns double precision
  language plpgsql
  stable
  security definer
as $$
declare
  v_cashflows jsonb;
  v_count     int;
begin
  -- Sestavení cashflow z valuations: první = -value (investice), poslední = +value (výnos)
  select
    jsonb_agg(
      jsonb_build_object(
        'amount', case
                    when rn = 1 then -v.value_czk  -- první = výdaj
                    when rn = cnt then v.value_czk  -- poslední = příjem
                    else 0                          -- mezilehlé ignoruj (alternativa: použij jako mezivýplaty)
                  end,
        'date',   to_char(v.valued_at::date, 'YYYY-MM-DD')
      )
      order by v.valued_at
    ) filter (where rn = 1 or rn = cnt),
    max(rn)
  into v_cashflows, v_count
  from (
    select
      v.*,
      row_number() over (order by v.valued_at) as rn,
      count(*) over ()                          as cnt
    from pfm.valuations v
    where v.holding_id = p_holding_id
      and v.user_id    = p_user_id
  ) v;

  if v_count < 2 then
    return null;
  end if;

  return pfm.xirr(v_cashflows);
end;
$$;

comment on function pfm.holding_xirr(uuid, uuid) is
  'XIRR pro jedno holding z časové řady valuations. Vrátí p.a. rate nebo NULL (<2 záznamy).';

-- ------------------------------------------------------------
-- 11. Grant pohledů na authenticated roli (Supabase)
-- ------------------------------------------------------------

grant select on pfm.v_holdings_czk    to authenticated;
grant select on pfm.v_net_worth       to authenticated;
grant select on pfm.v_allocation      to authenticated;
grant select on pfm.v_drift           to authenticated;
grant select on pfm.v_concentration   to authenticated;
grant select on pfm.v_liquidity_ladder to authenticated;
grant select on pfm.v_tax_test        to authenticated;

grant execute on function pfm.xirr(jsonb, double precision, int, double precision) to authenticated;
grant execute on function pfm.holding_xirr(uuid, uuid) to authenticated;
grant execute on function pfm.fx_latest(char) to authenticated;
grant execute on function pfm.fx_latest_date(char) to authenticated;
