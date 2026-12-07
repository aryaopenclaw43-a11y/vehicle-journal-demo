-- Work order 6, E1: the wish list (ideas jotted down anywhere). created_at and soft delete.
create table journal.wishes (
  id         serial primary key,
  body       text not null,
  page       text,
  status     text not null default 'open' check (status in ('open', 'work_order', 'done')),
  created_at timestamptz not null default now(),
  deleted_at timestamptz
);
