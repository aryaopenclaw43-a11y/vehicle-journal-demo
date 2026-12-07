create table if not exists journal.migrations (
  name       text primary key,
  applied_at timestamptz not null default now()
);

create table if not exists journal.settings (
  key        text primary key,
  value      jsonb not null,
  note       text,
  updated_at timestamptz not null default now()
);
