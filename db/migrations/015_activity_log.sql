-- Work order 2, S5 and S3: a log of every change made through the dashboard, with the old and new row.
-- The "Undo" toast restores a row from this log. Secrets and photo contents are never stored here:
-- photo tables hold only a file name, and the settings table holds no keys or tokens (those live in .env).

create table journal.activity_log (
  id         bigserial primary key,
  at         timestamptz not null default now(),
  tbl        text not null,
  op         text not null check (op in ('INSERT', 'UPDATE', 'DELETE')),
  row_key    text not null,
  old_data   jsonb,
  new_data   jsonb,
  undone_at  timestamptz
);
create index activity_log_at_idx on journal.activity_log (at desc);

create function journal.log_change() returns trigger language plpgsql as $$
declare
  pk text := tg_argv[0];
  o jsonb := case when tg_op = 'INSERT' then null else to_jsonb(old) end;
  n jsonb := case when tg_op = 'DELETE' then null else to_jsonb(new) end;
  r jsonb := coalesce(n, o);
begin
  -- Automatic work is not "a change made through the dashboard": skip it.
  if tg_table_name = 'settings' and r->>'key' = 'gas_checked_at' then return null; end if;
  if tg_table_name = 'price_history' and coalesce(r->>'note', '') like 'NRCan%' then return null; end if;
  if tg_table_name = 'drive_tags' and coalesce(r->>'source', '') = 'auto' then return null; end if;
  if tg_op = 'UPDATE' and o = n then return null; end if;
  insert into journal.activity_log (tbl, op, row_key, old_data, new_data)
  values (tg_table_name, tg_op, r->>pk, o, n);
  return null;
end $$;

do $$
declare t record;
begin
  for t in select * from (values
    ('charge_costs', 'charging_process_id'), ('place_prices', 'address_id'), ('home_energy', 'id'),
    ('drive_tags', 'drive_id'), ('drive_notes', 'drive_id'), ('drive_photos', 'id'), ('expense_photos', 'id'),
    ('tag_rules', 'id'), ('notes', 'id'), ('service_items', 'id'), ('service_log', 'id'),
    ('uber_earnings', 'id'), ('expenses', 'id'), ('renewals', 'id'), ('budgets', 'category'),
    ('value_estimates', 'id'), ('price_history', 'id'), ('shifts', 'id'), ('settings', 'key')
  ) as v(tbl, pk)
  loop
    execute format('create trigger %I after insert or update or delete on journal.%I for each row execute function journal.log_change(%L)',
                   'log_' || t.tbl, t.tbl, t.pk);
  end loop;
end $$;
