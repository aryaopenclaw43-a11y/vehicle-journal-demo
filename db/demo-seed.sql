-- Amounts, dates and names below are invented for this demo.
insert into journal.settings (key, value, note)
select key, value, 'Synthetic demo setting'
from (values
  ('delivery_date', to_jsonb((current_date - 62)::text)),
  ('goal_start_date', to_jsonb((current_date - 62)::text)),
  ('loan_first_payment', to_jsonb((current_date - 32)::text)),
  ('insurance_first_payment', to_jsonb((current_date - 53)::text)),
  ('weather_since', to_jsonb((current_date - 50)::text)),
  ('car_price_before_tax', '31750'),
  ('car_price_total', '34900'),
  ('down_payment', '6300'),
  ('goal_total', '36800'),
  ('loan_payment_month', '615'),
  ('loan_term_months', '54'),
  ('loan_rate_pct', '6.25'),
  ('insurance_month', '187'),
  ('split_payoff_pct', '60'),
  ('resale_estimate', '27200'),
  ('landlord_rate_per_kwh', '0.19'),
  ('hydro_rate_per_kwh', '0.18'),
  ('gas_price_per_litre', '1.48'),
  ('compare_civic_l100', '5.2'),
  ('compare_rav4_l100', '6.4'),
  ('compare_default', '"civic"'),
  ('mild_best_wh_km', '142'),
  ('wall_kwh_per_100km', '18.3'),
  ('fsd_month_price', '110'),
  ('home_address_id', '1'),
  ('school_lat', '0.012'),
  ('school_lon', '0.015'),
  ('school_name', '"Sample Market"'),
  ('weather_lat', '0.006'),
  ('weather_lon', '0.006'),
  ('map_tiles', '"none"')
) as defaults(key, value)
on conflict (key) do update set value = excluded.value, note = excluded.note;

update cars set exterior_color = 'DeepBlueMetallic' where id = 1;
update drives set outside_temp_avg = 19.5 where id in (4, 6);
update charges set fast_charger_present = true, charger_power = 44 where charging_process_id = 2;
update charging_processes set charge_energy_added = 31.4, charge_energy_used = 34.8, cost = 14.62 where id = 2;
update charges set charge_energy_added = 31.4 * extract(epoch from (date - cp.start_date)) / 3600
from charging_processes cp where charging_process_id = cp.id and cp.id = 2;

insert into journal.price_history (kind, price, effective_from, note)
values ('gas', 1.48, current_date - 70, 'Synthetic fuel tariff'),
       ('hydro', 0.18, current_date - 70, 'Synthetic utility tariff'),
       ('landlord', 0.19, current_date - 70, 'Synthetic home-charging tariff'),
       ('fast', 0.42, current_date - 70, 'Synthetic fast-charging tariff');

insert into journal.expenses (spent_on, category, amount, note)
values (current_date - 17, 'accessories', 42.60, 'Sample cargo organizer'),
       (current_date - 9, 'maintenance', 28.35, 'Sample cabin filter');

insert into journal.weather_hourly (at, temp_c, source)
select t, round((7 + 10*sin(extract(epoch from t)/129600) + 3*cos(extract(epoch from t)/13751))::numeric, 1),
       case when t > now() then 'forecast' else 'archive' end
from generate_series(date_trunc('hour', now()) - interval '48 days',
                     date_trunc('hour', now()) + interval '24 hours',
                     interval '1 hour') t
on conflict (at) do nothing;

insert into journal.home_energy (period_start, period_end, kwh, source, note)
values (date_trunc('month', current_date - interval '1 month')::date,
        date_trunc('month', current_date - interval '1 month')::date + 13, 53.8, 'Manual', 'Fictional wall-meter total');
