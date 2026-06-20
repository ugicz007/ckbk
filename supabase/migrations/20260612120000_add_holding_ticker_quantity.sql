-- Yahoo Finance ticker + share quantity for live_api holdings (stocks/ETF)
alter table pfm.holdings
  add column if not exists ticker text,
  add column if not exists quantity numeric(20,6);

create index if not exists holdings_ticker_idx on pfm.holdings (ticker)
  where ticker is not null;

comment on column pfm.holdings.ticker is 'Yahoo Finance symbol, e.g. AAPL, VWCE.DE';
comment on column pfm.holdings.quantity is 'Number of shares/units for live_api valuation';
