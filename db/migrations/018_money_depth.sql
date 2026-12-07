create table journal.car_values (
  id         serial primary key,
  on_date    date not null,
  value      numeric(10,2) not null check (value >= 0 and value <= 500000),
  note       text,
  created_at timestamptz not null default now(),
  deleted_at timestamptz
);
create index car_values_date_idx on journal.car_values (on_date);

create table journal.envelopes (
  id         serial primary key,
  name       text not null,
  target     numeric(10,2) not null check (target > 0 and target <= 1000000),
  sort       integer not null default 0,
  created_at timestamptz not null default now(),
  deleted_at timestamptz
);
