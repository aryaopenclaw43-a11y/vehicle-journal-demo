-- Feature work order, milestones 2 to 4: tag rules, drive notes and photos, shifts, tips, renewals, receipts,
-- value estimates, budgets. TeslaMate's own tables are never touched.

-- Item 32: "drives that start at [place] between [times] on [days] are [tag]"
create table journal.tag_rules (
  id         serial primary key,
  name       text not null,
  place      text not null,                 -- matched against the drive's start place name, ignoring case
  from_time  text not null default '00:00', -- local time, HH:MM
  to_time    text not null default '23:59',
  days       integer[] not null default '{0,1,2,3,4,5,6}', -- 0 = Sunday
  tag        text not null check (tag in ('uber', 'family', 'personal')),
  enabled    boolean not null default true,
  created_at timestamptz not null default now()
);

-- Item 38: a note and photos on a drive. Photo files live in the uploads volume, not in the database.
create table journal.drive_notes (
  drive_id   integer primary key,
  body       text not null default '',
  updated_at timestamptz not null default now()
);
create table journal.drive_photos (
  id         serial primary key,
  drive_id   integer not null,
  filename   text not null unique,
  mime       text not null,
  bytes      integer not null check (bytes > 0 and bytes <= 5242880),
  created_at timestamptz not null default now()
);
create index drive_photos_drive_idx on journal.drive_photos (drive_id);

create table journal.shifts (
  id         serial primary key,
  started_at timestamptz not null,
  ended_at   timestamptz,
  paid_km    numeric(8,1) check (paid_km is null or paid_km >= 0),
  note       text,
  created_at timestamptz not null default now(),
  check (ended_at is null or ended_at >= started_at)
);
create unique index shifts_one_open on journal.shifts ((true)) where ended_at is null;

-- Item 50: tips, and item 47: rows from an imported statement are remembered so a second import adds nothing.
alter table journal.uber_earnings add column tips numeric(10,2) not null default 0 check (tips >= 0);
alter table journal.uber_earnings add column import_hash text unique;

-- Item 56: renewals
create table journal.renewals (
  id         serial primary key,
  label      text not null,
  due_on     date not null,
  amount     numeric(10,2) check (amount is null or amount >= 0),
  note       text,
  created_at timestamptz not null default now()
);

-- Item 57: more expense categories
alter table journal.expenses drop constraint expenses_category_check;
alter table journal.expenses add constraint expenses_category_check
  check (category in ('winter_tires','accessories','tint','maintenance','other','tires','washes','parking','repairs','insurance'));

-- Item 58: receipt photos
create table journal.expense_photos (
  id         serial primary key,
  expense_id integer not null references journal.expenses (id) on delete cascade,
  filename   text not null unique,
  mime       text not null,
  bytes      integer not null check (bytes > 0 and bytes <= 5242880),
  created_at timestamptz not null default now()
);
create index expense_photos_idx on journal.expense_photos (expense_id);

-- Item 61: resale value, typed by hand
create table journal.value_estimates (
  id         serial primary key,
  on_date    date not null,
  value      numeric(10,2) not null check (value >= 0),
  note       text,
  created_at timestamptz not null default now()
);

-- Item 63: monthly cap per category
create table journal.budgets (
  category    text primary key,
  monthly_cap numeric(10,2) not null check (monthly_cap > 0)
);
