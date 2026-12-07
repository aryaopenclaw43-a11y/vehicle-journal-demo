-- Inputs for money and goals. Runs as dash_rw.

create table journal.uber_earnings (
  id           serial primary key,
  period_start date not null,
  period_end   date not null,
  amount       numeric(10,2) not null check (amount >= 0),
  note         text,
  created_at   timestamptz not null default now(),
  check (period_end >= period_start)
);

create table journal.expenses (
  id         serial primary key,
  spent_on   date not null,
  category   text not null check (category in ('winter_tires','accessories','tint','maintenance','other')),
  amount     numeric(10,2) not null check (amount >= 0),
  note       text,
  created_at timestamptz not null default now()
);

-- No foreign key to public.drives on purpose: TeslaMate must stay free to edit or delete its drives.
create table journal.drive_tags (
  drive_id   integer primary key,
  tag        text not null check (tag in ('uber','family','personal')),
  source     text not null check (source in ('auto','manual')),
  updated_at timestamptz not null default now()
);

-- Prices change over time. The price for a day is the latest row with effective_from <= that day.
create table journal.price_history (
  id             serial primary key,
  kind           text not null check (kind in ('gas','landlord','hydro','fast')),
  price          numeric(8,4) not null check (price >= 0),
  effective_from date not null,
  note           text,
  unique (kind, effective_from)
);





-- Prices moved to price_history. Add the rest of the settings.
delete from journal.settings where key in ('landlord_rate_per_kwh','gas_price_per_litre','hydro_rate_per_kwh');
