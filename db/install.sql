select pg_advisory_xact_lock(923461);
select to_regclass('journal.demo_seed_ready') is not null as installed \gset
\if :installed
  \quit
\endif

create role dash_ro login connection limit 6 password 'demo-reader-only';
create role dash_rw login connection limit 6 password 'demo-journal-writer';
alter role dash_ro set default_transaction_read_only = on;

revoke connect, temporary on database vehicle_journal_demo from public;
grant connect on database vehicle_journal_demo to dash_ro, dash_rw;
grant usage on schema public to dash_ro;
grant select on all tables in schema public to dash_ro;

create schema journal authorization dash_rw;
grant usage on schema journal to dash_ro;
alter default privileges for role dash_rw in schema journal grant select on tables to dash_ro;

set role dash_rw;
\ir migrations/001_settings.sql
\ir migrations/003_money.sql
\ir migrations/005_charging.sql
\ir migrations/007_sessions.sql
\ir migrations/008_weather.sql
\ir migrations/010_notifications.sql
\ir migrations/012_home_energy.sql
\ir migrations/013_home_cards.sql
\ir migrations/014_features.sql
\ir migrations/015_activity_log.sql
\ir migrations/016_milestones.sql
\ir migrations/017_ownership.sql
\ir migrations/018_money_depth.sql
\ir migrations/019_care.sql
\ir migrations/020_wishes.sql
\ir migrations/021_night_shift.sql
\ir migrations/022_prepared_fingerprint.sql
\ir migrations/023_time_bookmarks.sql
\ir migrations/024_track_index.sql
\ir migrations/025_figure_history.sql
\ir migrations/026_eras.sql
\ir migrations/027_road_trip_edits.sql
\ir migrations/028_photo_capture.sql
\ir migrations/029_front_editions.sql
\ir migrations/030_week_closures.sql
\ir migrations/031_drive_place_overrides.sql
\ir migrations/032_battery_readings.sql
reset role;

\ir round3-fixture.sql
\ir round4-fixture.sql
\ir wo11-route-fixture.sql
\ir demo-seed.sql

set role dash_rw;
create table journal.demo_seed_ready (installed_at timestamptz not null default now());
insert into journal.demo_seed_ready default values;
reset role;
