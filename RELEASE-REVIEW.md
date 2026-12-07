# Release review

Run `node scripts/audit-release.mjs` with Node.js 24. The check reports only filenames and rule names. It checks for unexpected files and binaries, common credential signatures, private endpoints and paths, and WebP metadata chunks. Pattern checks can miss identifiers, so inspect the fictional seed and the app configuration when reviewing future changes.

- `compose.yaml` defines a separate, internal Docker network, database, uploads volume and Vault volume. The database has no published port. A TCP relay publishes the web port on host loopback and forwards only to the app. The app and database attach solely to the internal network. The browser uses its own localhost subdomain so cookies, app storage and caches are scoped to the demo. The demo contains fixture-only passwords that work only within this stack.
- `db/install.sql` runs once per database volume. Its schema and fixtures rely on an empty database created by the one-shot official schema migration job.
- `db/demo-seed.sql` and the three fixture SQL files create the fictional records. The migration directory defines Journal tables and generic service items.
- `src/server/db.ts` fixes the app to the demo database service. `src/server/live.ts` supplies simulated telemetry without a broker. Weather is seeded and the browser Content Security Policy limits resource loads to this app.
- Media packaging allows only the new demo scene and app-native icon or text assets. The source archive should contain the same files as the reviewed folder.

Use the README for setup and the list of demo limitations.

After the Docker stack starts, run `node scripts/smoke-demo.mjs` to check the hostname, database roles, simulated feed, sampled dashboard pages, replay data and demo artwork.

## Where demo dates and hours come from

The seed SQL generates drive, charging, weather and odometer timestamps from the local demo's initialization clock and explicit UTC offsets. The earnings preview also generates its sample delivery shifts in UTC. Date labels in the source that illustrate input formats or controls are examples. The seed file scan flags hardcoded calendar timestamps, and the release archive contains the source fixtures rather than a running database or its volumes.
