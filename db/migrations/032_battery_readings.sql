-- Shown on the Battery page on top of TeslaMate's data; TeslaMate's own tables are never written. Deleting rows undoes the import.
create table journal.battery_readings (
  at            timestamptz primary key,
  odometer_km   numeric not null check (odometer_km >= 0),
  max_range_km  numeric check (max_range_km is null or max_range_km > 0),
  usable_kwh    numeric check (usable_kwh is null or usable_kwh > 0),
  source        text not null default 'csv-import'
);
