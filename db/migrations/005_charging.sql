-- Charging costs and the live logger. Runs as dash_rw.

-- Price per kWh for a charging place (fast chargers). Overrides the general "fast" price.
create table journal.place_prices (
  address_id    integer primary key,   -- TeslaMate addresses.id
  price_per_kwh numeric(8,4) not null check (price_per_kwh >= 0),
  note          text,
  updated_at    timestamptz not null default now()
);

-- The exact amount paid for one charge, when you know it. Wins over any rate.
create table journal.charge_costs (
  charging_process_id integer primary key,  -- TeslaMate charging_processes.id
  cost                numeric(10,2) not null check (cost >= 0),
  note                text,
  updated_at          timestamptz not null default now()
);

-- Every 15 minutes, plus whenever the plug or climate changes. Written by the dashboard's MQTT logger.
create table journal.vehicle_snapshots (
  id                 bigserial primary key,
  at                 timestamptz not null default now(),
  reason             text not null default 'interval',
  state              text,
  battery_level      smallint,
  usable_battery_level smallint,
  rated_range_km     numeric(6,1),
  plugged_in         boolean,
  charging_state     text,
  charger_voltage    smallint,
  charger_power      numeric(6,1),
  outside_temp       numeric(4,1),
  inside_temp        numeric(4,1),
  is_preconditioning boolean,
  is_climate_on      boolean,
  geofence           text,
  odometer           numeric(9,1)
);
create index vehicle_snapshots_at on journal.vehicle_snapshots (at);

create table journal.plug_events (
  id            bigserial primary key,
  at            timestamptz not null default now(),
  plugged_in    boolean not null,
  battery_level smallint,
  outside_temp  numeric(4,1),
  geofence      text
);
create index plug_events_at on journal.plug_events (at);
