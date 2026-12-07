-- Work order 5, E1: glovebox documents, tire sets, charger notes. Every table has created_at and soft delete.

-- Glovebox: one row per document. The file lives in the uploads volume, never in the database.
create table journal.documents (
  id         serial primary key,
  kind       text not null check (kind in ('insurance', 'registration', 'loan', 'warranty', 'purchase', 'other')),
  title      text not null,
  expires_on date,
  filename   text unique,
  mime       text,
  bytes      integer check (bytes is null or (bytes > 0 and bytes <= 10485760)),
  note       text,
  created_at timestamptz not null default now(),
  deleted_at timestamptz
);

create table journal.tire_sets (
  id         serial primary key,
  name       text not null,
  season     text not null check (season in ('summer', 'winter', 'all')),
  note       text,
  created_at timestamptz not null default now(),
  deleted_at timestamptz
);
create table journal.tire_events (
  id         serial primary key,
  set_id     integer not null references journal.tire_sets (id),
  kind       text not null check (kind in ('on', 'off', 'tread')),
  on_date    date not null,
  odometer   numeric(9,1),
  tread_mm   numeric(3,1) check (tread_mm is null or (tread_mm >= 0 and tread_mm <= 15)),
  note       text,
  created_at timestamptz not null default now(),
  deleted_at timestamptz
);
create index tire_events_set_idx on journal.tire_events (set_id, on_date);

-- A star rating and a note per charging place.
create table journal.charger_notes (
  id         serial primary key,
  place      text not null,
  stars      smallint check (stars is null or (stars between 1 and 5)),
  note       text,
  created_at timestamptz not null default now(),
  deleted_at timestamptz
);
create index charger_notes_place_idx on journal.charger_notes (lower(place));
