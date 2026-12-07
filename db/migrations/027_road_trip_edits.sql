create table journal.road_trip_edits (
  car_id smallint primary key,
  revision integer not null check (revision > 0),
  groups jsonb not null check (jsonb_typeof(groups) = 'array')
);
