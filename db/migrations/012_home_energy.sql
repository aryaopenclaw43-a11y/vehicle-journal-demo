-- Home charging energy entered by hand, for days TeslaMate didn't record (e.g. from the Tesla app's charge stats).
-- Counted in the landlord bill at the landlord price on period_end. One entry stays inside one month.
create table journal.home_energy (
  id           serial primary key,
  period_start date not null,
  period_end   date not null,
  kwh          numeric(8,2) not null check (kwh > 0 and kwh < 5000),
  source       text not null default 'Tesla app',
  note         text,
  created_at   timestamptz not null default now(),
  check (period_end >= period_start),
  check (date_trunc('month', period_start) = date_trunc('month', period_end))
);
