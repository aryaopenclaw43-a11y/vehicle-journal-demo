-- Work order 2, L6: milestone cards. A milestone is shown once; this table remembers which ones were shown and when.
create table journal.milestones (
  key       text primary key,
  label     text not null,
  detail    text,
  shown_at  timestamptz not null default now()
);
