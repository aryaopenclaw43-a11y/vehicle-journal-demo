create table journal.figure_history (
  figure_id text not null,
  day date not null,
  value jsonb not null check (jsonb_typeof(value) in ('number', 'string')),
  captured_at timestamptz not null,
  source text not null check (source in ('snapshot', 'recorded')),
  created_at timestamptz not null default now(),
  primary key (figure_id, day)
);
create index figure_history_day_idx on journal.figure_history(day);

create table journal.figure_history_cursor (
  job text primary key,
  last_day date not null
);
