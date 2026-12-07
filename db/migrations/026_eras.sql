create table journal.eras (
  id text primary key,
  day date not null,
  name text not null check (length(name) between 1 and 100),
  color smallint not null check (color between 0 and 4),
  created_at timestamptz not null default now(),
  deleted_at timestamptz
);
