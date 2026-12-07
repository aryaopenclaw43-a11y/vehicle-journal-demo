create table journal.indexed_tracks (
  drive_id integer primary key,
  first_x integer,
  first_y integer,
  last_x integer,
  last_y integer,
  profile jsonb,
  created_at timestamptz not null default now(),
  deleted_at timestamptz
);

create table journal.track_cells (
  drive_id integer not null references journal.indexed_tracks(drive_id) on delete cascade,
  x integer not null,
  y integer not null,
  first_at timestamptz not null,
  last_at timestamptz not null,
  passage integer not null,
  mean_speed double precision,
  estimated_net_kwh double precision,
  created_at timestamptz not null default now(),
  deleted_at timestamptz,
  primary key(drive_id, x, y)
);

-- Names are keyed to the oldest drive in the detected cluster.
create table journal.routes (
  id integer primary key,
  name text not null check (length(name) between 1 and 100),
  created_at timestamptz not null default now(),
  deleted_at timestamptz
);
