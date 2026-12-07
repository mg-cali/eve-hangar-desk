-- Capsuleer roster order on the hangar desk.
alter table eve_characters add column if not exists sort_order integer not null default 0;
