create table journal.bookmarks (
  id integer generated always as identity primary key,
  day date not null,
  seconds integer not null check (seconds between 0 and 86399),
  note text not null check (length(note) between 1 and 200),
  created_at timestamptz not null default now(),
  deleted_at timestamptz
);
create index bookmarks_day_idx on journal.bookmarks(day, seconds) where deleted_at is null;
