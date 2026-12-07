create table journal.week_closures (
  week_start date primary key check (extract(isodow from week_start) = 1),
  closed_at timestamptz not null default now()
);
