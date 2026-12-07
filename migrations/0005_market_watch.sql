create table if not exists eve_market_watch (
  user_id text not null,
  type_id integer not null,
  name text not null,
  created_at timestamptz not null default now(),
  primary key (user_id, type_id)
);
create index if not exists eve_market_watch_user_idx on eve_market_watch (user_id);
