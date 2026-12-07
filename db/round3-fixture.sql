\set ON_ERROR_STOP on

insert into car_settings (id) values (1);
insert into cars (id, eid, vid, model, efficiency, vin, name, settings_id, inserted_at, updated_at)
values (1, 1, 1, '3', 0.147, 'SYNTHETIC_FIXTURE', 'Demo EV', 1, now(), now());
insert into addresses (id, name, display_name, latitude, longitude, inserted_at, updated_at)
values (1, 'Demo Harbour', 'Demo Harbour', 0.006, 0.006, now(), now()),
       (2, 'Sample Market', 'Sample Market', 0.012, 0.015, now(), now());

insert into drives
  (id, car_id, start_date, end_date, distance, duration_min, start_km, end_km,
   start_ideal_range_km, end_ideal_range_km, start_rated_range_km, end_rated_range_km,
   speed_max, power_max, power_min, outside_temp_avg, inside_temp_avg, start_address_id, end_address_id)
select n, 1, utc_start, utc_start + interval '20 minutes', 12 + n, 20, 14000 + n * 20, 14012 + n * 21,
       340, 321, 338, 319, 70, 45, -20, 4 - n, 20, 1, 2
from generate_series(1, 8) as n
cross join lateral (select date_trunc('day', now() at time zone 'UTC') - n * interval '1 day'
  + interval '7 hours 10 minutes' + n * interval '47 minutes' as utc_start) t;

insert into positions
  (id, date, latitude, longitude, car_id, drive_id, odometer, speed, power, outside_temp, inside_temp,
   battery_level, usable_battery_level, ideal_battery_range_km, rated_battery_range_km, elevation,
   tpms_pressure_fl, tpms_pressure_fr, tpms_pressure_rl, tpms_pressure_rr)
select d.id * 100 + p, d.start_date + p * interval '30 seconds', 0.006 + p * 0.00018, 0.006 + p * 0.00026, d.car_id, d.id,
       d.start_km + p * d.distance / 40, abs((p * 7) % 55), (p * 5) % 40 - 6,
       d.outside_temp_avg, d.inside_temp_avg, 75 - p / 10, 74 - p / 10, 340 - p * 0.5, 338 - p * 0.5, 120 + p,
       2.91, 2.90, 2.89, 2.90
from drives d cross join generate_series(0, 40) p;
update drives set start_position_id = id * 100, end_position_id = id * 100 + 40;

insert into charging_processes
  (id, position_id, car_id, start_date, end_date, duration_min, charge_energy_added, charge_energy_used,
   start_battery_level, end_battery_level, start_ideal_range_km, end_ideal_range_km,
   start_rated_range_km, end_rated_range_km, outside_temp_avg, address_id, cost)
select id, end_position_id, 1, end_date + interval '5 minutes', end_date + interval '65 minutes',
       60, 6.2, 7.1, 65, 76, 320, 350, 318, 348, outside_temp_avg, 2, 1.23
from drives where id <= 3;
insert into charges
  (date, battery_level, charge_energy_added, charger_actual_current, charger_phases, charger_power,
   charger_voltage, fast_charger_present, ideal_battery_range_km, outside_temp, charging_process_id, rated_battery_range_km)
select cp.start_date + step * interval '5 minutes', 65 + step, step * 0.52, 30, 1, 7, 240, false,
       320 + step * 2.5, cp.outside_temp_avg, cp.id, 318 + step * 2.5
from charging_processes cp cross join generate_series(0, 12) step;

insert into journal.drive_tags (drive_id, tag, source)
select id, case when id % 2 = 0 then 'uber' else 'personal' end, 'manual' from drives;
insert into journal.uber_earnings (period_start, period_end, amount, note)
values (current_date - 8, current_date - 1, 71.23, 'Synthetic income');
insert into journal.expenses (spent_on, category, amount, note)
values (current_date - 5, 'maintenance', 23.45, 'Synthetic expense');
insert into journal.vehicle_snapshots
  (at, reason, state, battery_level, usable_battery_level, rated_range_km, plugged_in,
   charging_state, charger_power, outside_temp, inside_temp, odometer)
select now() - n * interval '15 minutes', 'interval',
       case when n < 4 then 'charging' else 'online' end, 72 - n, 71 - n,
       335 - n, n < 4, case when n < 4 then 'Charging' else 'Disconnected' end, case when n < 4 then 7 end,
       -3, 20, 14200
from generate_series(0, 12) n;

insert into journal.settings (key, value)
values ('home_view', '"board"'), ('tour_seen', 'true'), ('uber_start_date', to_jsonb((current_date - 10)::text))
on conflict (key) do update set value = excluded.value;
-- The standard route sweep starts after dismissal of the seeded 10,000 km celebration.
insert into journal.milestones (key, label, detail)
values ('km-10000', '10,000 km', 'Synthetic milestone already shown.');
