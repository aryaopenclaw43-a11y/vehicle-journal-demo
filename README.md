# Vehicle Journal Demo

Explore the dashboard with a fictional electric car. The demo includes drives and route playback, charging, energy and battery charts, a spending ledger, a payoff planner, service logs, notes and reports. You can change settings and add entries as you explore.

## Start here

1. Install Docker with Compose. On Windows or macOS, start Docker Desktop and wait for the engine to be ready.
2. Open a terminal in the folder containing this README and `compose.yaml`. On Windows, you can open the folder in File Explorer, type `powershell` in its address bar and press Enter.
3. Run:

   ```sh
   docker compose up --build -d
   docker compose ps -a
   ```

4. Open [Vehicle Journal Demo](http://journal-demo.localhost:3180) on the same computer. First setup downloads the public container images and JavaScript packages, compiles the dashboard and creates its sample database. It can take several minutes. `demo-schema` and `demo-seed` are setup jobs, so an exit code of 0 is expected. The web app and relay should remain running.
5. Open **Settings → Guided tour** for a short walkthrough, or choose **Settings → Simple mode** to start with the core views.

Use the demo hostname from step 4 so its browser settings stay separate. A Tesla account and an existing TeslaMate installation are unnecessary. An official TeslaMate container runs only the schema setup command against the dedicated demo database, then exits.

## Make it yours

| What to change | Where to do it |
| --- | --- |
| Core-only layout and fewer effects | **Settings → Simple mode**. Use **Everything** there to restore the optional views. |
| Theme, text size, tire-pressure units and motion | **Settings → Appearance and motion** and **Dashboard themes**. |
| Initial page and Home cards | **Settings → Home view**. |
| Vehicle label and running-cost assumptions | **Settings → Car and alerts**, **Car, loan and goal**, **Prices**, and **Payoff planner**. |
| Entries, notes and service history | **Money → Ledger**, **Mind**, and **Car → Care**. Try a sample expense or service entry to see the figures update. |
| Hide sensitive details on screen | Use the **Privacy** control in the top bar. The **Demo** display toggle is for showing a masked example and pauses editing while active. |

Browser preferences apply to that browser. Journal edits, financial settings and uploads use the local demo's Docker volumes. The seeded telemetry stays fictional even when you change the vehicle name and assumptions. There is no live vehicle setup or telemetry import in this edition. Run your own copy for independent records. This local demo has no multi-user authentication.

## What is included

| Area | Availability |
| --- | --- |
| Home, Board, drives, replay, charging, battery, energy and car care | Available with the fictional dataset. Some statistics need more history and can show an empty state. |
| Ledger, payoff scenarios, notes and reports | Available using local demo records. You can add your own entries to the local copy. |
| Themes, Simple mode, privacy controls and guided tour | Available in Settings. |
| Maps and visual rooms | Routes use fictional coordinates on a tile-free map. Some art-heavy views use simpler graphics or show an unavailable-media state. The private photo, clip, map tile and 3D asset packs are excluded. |
| Live vehicle and weather feeds, remote phone access, Grafana, Telegram and host backups | These integrations are disabled or represented by sample readings. |

## Stop, restart or reset

- **Stop and keep your edits** with `docker compose down`. Use `docker compose up -d` to start again.
- **Reset to the fictional starting records** with `docker compose down --volumes` followed by `docker compose up -d`. The reset deletes this demo's local edits, notes and uploads.
- **If the page fails to open**, check `docker compose ps -a` and `docker compose logs --tail 50 demo-web demo-relay`. If a setup job shows a nonzero exit code, check `docker compose logs --tail 50 demo-schema demo-seed`. The demo needs local port 3180.

## Source and credits

The dashboard includes MIT-licensed code from [next-shadcn-admin-dashboard](https://github.com/arhamkhnz/next-shadcn-admin-dashboard/tree/3d1d6f4). Its copyright and license are in [LICENSE](LICENSE). The unmodified [TeslaMate 4.4.0](https://github.com/teslamate-org/teslamate/releases/tag/v4.4.0) image is a separate setup dependency under its upstream license. This demo is an independent project.

See [ARTWORK.md](ARTWORK.md) for the bundled illustration and [RELEASE-REVIEW.md](RELEASE-REVIEW.md) for the privacy checks and smoke test.
