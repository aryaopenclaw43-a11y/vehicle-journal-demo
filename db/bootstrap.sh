#!/bin/sh
# Apply the fixture atomically. A restart preserves writes made to the demo.
set -eu
export PGPASSWORD=demo-bootstrap-only
psql --no-psqlrc --set ON_ERROR_STOP=1 --host demo-db \
  --username demo_bootstrap --dbname vehicle_journal_demo \
  --single-transaction --file /demo-db/install.sql
