-- Work sessions: drives grouped until the car is parked for 60 minutes. Rebuilt by the dashboard's worker.
create table journal.sessions (
  id          integer primary key,          -- the first drive's id, so it stays stable across rebuilds
  start_date  timestamptz not null,
  end_date    timestamptz not null,
  drive_ids   integer[] not null,
  km          numeric(8,2) not null,
  minutes     integer not null,
  start_place text,
  end_place   text,
  rebuilt_at  timestamptz not null default now()
);
create index sessions_start on journal.sessions (start_date);
