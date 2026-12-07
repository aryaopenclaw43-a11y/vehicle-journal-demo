-- Pages read it on top of TeslaMate's data; TeslaMate's own tables are never written. Removing the row undoes the fix.
create table journal.drive_place_overrides (
  drive_id   integer primary key,
  start_name text check (start_name is null or length(start_name) between 1 and 80),
  end_name   text check (end_name is null or length(end_name) between 1 and 80),
  created_at timestamptz not null default now(),
  check (start_name is not null or end_name is not null)
);

create trigger log_drive_place_overrides after insert or update or delete on journal.drive_place_overrides
  for each row execute function journal.log_change('drive_id');
