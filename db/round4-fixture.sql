\set ON_ERROR_STOP on

-- Fictional equatorial track, there and back. Trip 9 is outside the distance
-- threshold but no point or label belongs to the live installation.
insert into journal.settings (key, value)
values ('home_lat', '0.006'), ('home_lon', '0.006'), ('place_radius_m', '300')
on conflict (key) do update set value = excluded.value;

insert into drives (id, car_id, start_date, end_date, distance, duration_min, start_km, end_km,
  start_ideal_range_km, end_ideal_range_km, start_rated_range_km, end_rated_range_km,
  outside_temp_avg, start_address_id, end_address_id)
select 9, 1, at, at + interval '4 hours', 360, 240, 13640, 14000, 450, 100, 440, 100, 7, 1, 1
from (select date_trunc('day', now() at time zone 'UTC') - interval '12 days' + interval '9 hours 25 minutes' as at) f;

insert into positions (id, date, latitude, longitude, drive_id, car_id, odometer,
  outside_temp, battery_level, rated_battery_range_km)
select 900 + step, d.start_date + step * interval '2 hours',
  case when step = 1 then 1.506 else 0.006 end, 0.006,
  9, 1, 13640 + step * 180, 7, 90 - step * 30, 440 - step * 170
from drives d cross join generate_series(0, 2) step where id = 9;

update drives set start_position_id = 900, end_position_id = 902 where id = 9;
