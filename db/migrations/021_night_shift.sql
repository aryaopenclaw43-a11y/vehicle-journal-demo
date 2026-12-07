-- Work order 6, G2: the Night Shift. Prepared figures and a log of each night's run. created_at and soft delete on the log.
create table journal.prepared (
  key           text primary key,
  value         jsonb not null,
  inputs_latest timestamptz not null,
  computed_at   timestamptz not null default now()
);
create table journal.night_shifts (
  id          serial primary key,
  started_at  timestamptz not null,
  finished_at timestamptz,
  ms          integer,
  status      text not null default 'done' check (status in ('done', 'skipped', 'failed')),
  note        text,
  items       jsonb not null default '[]',
  created_at  timestamptz not null default now(),
  deleted_at  timestamptz
);
create index night_shifts_started_idx on journal.night_shifts (started_at desc);
