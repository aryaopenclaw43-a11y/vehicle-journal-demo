// Copies the map library's worker file into public/ so the browser can load it from this site.
// Runs before every build ("prebuild" in package.json), so it always matches the installed version.
import { copyFileSync, mkdirSync } from "node:fs";

mkdirSync("public/maplibre", { recursive: true });
copyFileSync("node_modules/maplibre-gl/dist/maplibre-gl-worker.mjs", "public/maplibre/maplibre-gl-worker.mjs");
console.log("map worker copied to public/maplibre");
