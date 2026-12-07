-- Capsuleer command snapshot: wallet, skills, location, ship.
alter table eve_characters add column if not exists wallet_isk double precision;
alter table eve_characters add column if not exists total_sp bigint;
alter table eve_characters add column if not exists unallocated_sp bigint;
alter table eve_characters add column if not exists training_skill_id integer;
alter table eve_characters add column if not exists training_skill_name text;
alter table eve_characters add column if not exists training_to_level integer;
alter table eve_characters add column if not exists training_end_at timestamptz;
alter table eve_characters add column if not exists location_system_id bigint;
alter table eve_characters add column if not exists location_system_name text;
alter table eve_characters add column if not exists location_name text;
alter table eve_characters add column if not exists location_security double precision;
alter table eve_characters add column if not exists ship_type_id integer;
alter table eve_characters add column if not exists ship_type_name text;
alter table eve_characters add column if not exists ship_name text;
alter table eve_characters add column if not exists is_online boolean;
alter table eve_characters add column if not exists last_login_at timestamptz;
alter table eve_characters add column if not exists snapshot_at timestamptz;
