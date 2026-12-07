create table journal.front_editions (
  day date not null,
  edition text not null check (edition in ('Morning', 'Evening')),
  captured_at timestamptz not null default now(),
  original jsonb not null check (jsonb_typeof(original) = 'object'),
  discreet jsonb not null check (jsonb_typeof(discreet) = 'object'),
  primary key (day, edition)
);
