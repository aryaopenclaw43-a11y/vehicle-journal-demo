-- What the dashboard has already sent by Telegram, so restarts never send twice.
create table journal.notifications_sent (
  key     text primary key,     -- e.g. summary:2026-11-10, bill:2026-10, alert:tires
  sent_at timestamptz not null default now(),
  detail  text
);
