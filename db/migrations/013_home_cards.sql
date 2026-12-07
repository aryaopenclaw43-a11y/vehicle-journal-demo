-- Milestone 1 (feature work order): next service due (item 25) and quick notes (item 22).
-- Home card order and hidden cards are kept in journal.settings as "home_layout", so they need no table.

create table journal.service_items (
  id           serial primary key,
  key          text not null unique,
  label        text not null,
  every_km     integer check (every_km is null or every_km > 0),
  every_months integer check (every_months is null or every_months > 0),
  sort         integer not null default 0,
  check (every_km is not null or every_months is not null)
);

create table journal.service_log (
  id          serial primary key,
  item_id     integer not null references journal.service_items (id) on delete cascade,
  done_on     date not null,
  odometer_km numeric(9,1),
  note        text,
  created_at  timestamptz not null default now()
);
create index service_log_item_idx on journal.service_log (item_id, done_on desc);

create table journal.notes (
  id         serial primary key,
  body       text not null check (length(body) between 1 and 2000),
  created_at timestamptz not null default now()
);

-- Starting intervals. Change them in the app; nothing here is a Tesla recommendation to rely on.
insert into journal.service_items (key, label, every_km, every_months, sort) values
  ('tire_rotation', 'Tire rotation', 10000, 6, 1),
  ('cabin_filter', 'Cabin air filter', null, 24, 2),
  ('brake_fluid', 'Brake fluid check', null, 24, 3),
  ('wipers', 'Wiper blades', null, 12, 4),
  ('washer_fluid', 'Washer fluid', null, 3, 5);
