-- Hourly synthetic weather used for parked periods.
create table journal.weather_hourly (
  at          timestamptz primary key,   -- start of the hour, UTC
  temp_c      numeric(4,1) not null,
  source      text not null check (source in ('archive','forecast')),
  fetched_at  timestamptz not null default now()
);
