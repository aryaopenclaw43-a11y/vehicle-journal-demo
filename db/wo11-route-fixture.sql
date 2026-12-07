-- Two recorded drives share a five-cell path for route-library acceptance.

insert into journal.indexed_tracks (drive_id, first_x, first_y, last_x, last_y)
select id, 0, 0, 4, 0 from drives where id in (1, 2);
insert into journal.track_cells (drive_id, x, y, first_at, last_at, passage)
select id, step, 0, start_date + step * interval '1 minute',
       start_date + step * interval '1 minute', step
from drives cross join generate_series(0, 4) step where id in (1, 2);

-- Generate weather and odometer edge cases from the demo clock.
-- The last two readings straddle a UTC midnight.
insert into journal.weather_hourly (at, temp_c, source)
select date_trunc('month', now(), 'UTC') + dated."offset", dated.temp_c, dated.source
from (values
  (interval '-1 day +5 hours', -45, 'archive'),
  (interval '-1 day +9 hours', -20, 'archive'),
  (interval '2 hours', -31, 'archive'),
  (interval '9 hours', -37, 'forecast'),
  (interval '1 day +3 hours', -34, 'archive')
) dated("offset", temp_c, source)
on conflict (at) do nothing;

insert into positions (id, date, car_id, latitude, longitude, odometer)
select 600000 + sample.id, date_trunc('day', now() at time zone 'UTC') + sample."offset",
       1, 0.006, 0.006, sample.odometer
from (values
  (1, interval '-10 days +1 hour +55 minutes', 9999),
  (2, interval '-10 days +2 hours', 10001),
  (3, interval '-10 days +23 hours +55 minutes', 11999),
  (4, interval '-9 days +5 minutes', 12001)
) sample(id, "offset", odometer);

insert into journal.figure_history (figure_id, day, value, captured_at, source) values
  ('battery.level', current_date - 4, '75', now(), 'recorded'),
  ('battery.level', current_date - 3, '81', now(), 'recorded'),
  ('money.jar', current_date - 4, '10', now(), 'recorded'),
  ('money.jar', current_date - 3, '20', now(), 'recorded');
