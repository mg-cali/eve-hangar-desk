-- EVE Online hangar: per-user characters/assets plus shared universe caches.

create table if not exists eve_settings (
  user_id text primary key,
  client_id text not null,
  client_secret text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists eve_oauth_states (
  state text primary key,
  user_id text not null,
  code_verifier text not null,
  redirect_uri text not null,
  created_at timestamptz not null default now()
);

create table if not exists eve_characters (
  user_id text not null,
  character_id bigint not null,
  character_name text not null,
  owner_hash text,
  corporation_id bigint,
  corporation_name text,
  alliance_id bigint,
  alliance_name text,
  access_token text not null,
  refresh_token text not null,
  token_expires_at timestamptz not null,
  scopes text not null,
  last_sync_at timestamptz,
  sync_error text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (user_id, character_id)
);

create table if not exists eve_assets (
  user_id text not null,
  character_id bigint not null,
  item_id text not null,
  type_id integer not null,
  quantity bigint not null,
  location_id text not null,
  location_type text not null,
  location_flag text not null,
  is_singleton boolean not null default false,
  is_blueprint_copy boolean,
  primary key (user_id, character_id, item_id)
);
create index if not exists eve_assets_user_idx on eve_assets (user_id);
create index if not exists eve_assets_char_idx on eve_assets (user_id, character_id);
create index if not exists eve_assets_type_idx on eve_assets (type_id);
create index if not exists eve_assets_loc_idx on eve_assets (location_id);

create table if not exists eve_types (
  type_id integer primary key,
  name text not null,
  group_id integer,
  group_name text,
  category_id integer,
  category_name text,
  volume double precision,
  packaged_volume double precision,
  updated_at timestamptz not null default now()
);

create table if not exists eve_locations (
  location_id text primary key,
  name text not null,
  kind text not null,
  system_id bigint,
  system_name text,
  region_id bigint,
  region_name text,
  security_status double precision,
  updated_at timestamptz not null default now()
);

create table if not exists eve_prices (
  type_id integer primary key,
  average_price double precision,
  adjusted_price double precision,
  updated_at timestamptz not null default now()
);
