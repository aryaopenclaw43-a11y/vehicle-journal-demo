-- Work order 6, D1: the care log (wash, wipers, filters, tire rotation). created_at and soft delete.
create table journal.care_log (
  id         serial primary key,
  kind       text not null check (kind in ('wash', 'interior', 'wipers', 'washer_fluid', 'cabin_filter', 'tire_rotation')),
  done_on    date not null,
  cost       numeric(8,2) check (cost is null or (cost >= 0 and cost <= 10000)),
  note       text,
  expense_id integer,
  created_at timestamptz not null default now(),
  deleted_at timestamptz
);
create index care_log_kind_idx on journal.care_log (kind, done_on);
