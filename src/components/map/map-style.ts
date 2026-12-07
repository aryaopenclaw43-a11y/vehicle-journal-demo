// The look of the map. "local" is a street map and "satellite" is aerial photos with street names on top;
// both are drawn from files stored on this PC (see scripts/fetch-maps.mjs), so no outside server is contacted.

export type MapTiles = "none" | "osm" | "local" | "satellite";
export type Theme = "dark" | "light";
export const mapArtLooks = ["engraved", "watercolour", "blueprint", "orbit", "woodblock", "milled"] as const;
export type MapArtLook = typeof mapArtLooks[number];
/** The Snow Globe's hour of day: raised buildings, a flat shadow beside each one, and lit windows after dark. */
export type GlobeLight = "day" | "dusk" | "night";
export type MapInfo = { roads: { maxzoom: number } | null; sat: { minzoom: number; maxzoom: number; bounds: [number, number, number, number] } | null };

export const COLORS = {
  dark: { bg: "#16171a", line: "#d8c29d", dot: "#d8c29d", ring: "#0c0d0f" },
  light: { bg: "#ede9e0", line: "#7a5c2e", dot: "#7a5c2e", ring: "#ffffff" },
};

const PALETTE = {
  // Light Trails: near-black land, charcoal roads with faint edges, blue-black water. Dark by design, whatever the theme.
  trails: {
    land: "#07080a", water: "#08111b", green: "#0a100d", ground: "#090a0d", building: "#17191e", wall: "#20232a",
    minor: "#1a1c22", major: "#24272f", highway: "#2d3039", casing: "#0b0c0f", rail: "#1c1e24", path: "#1c1e24",
    text: "#7d796f", textDim: "#5a5750", halo: "#050506", sky: "#050506", horizon: "#0c0e12",
  },
  dark: {
    land: "#17181c", water: "#0f1c2a", green: "#17231c", ground: "#1b1c21", building: "#24262c", wall: "#30323a",
    minor: "#343640", major: "#484b57", highway: "#6b5e47", casing: "#101114", rail: "#34363d", path: "#3a3c44",
    text: "#b9b4a8", textDim: "#8b877e", halo: "#0c0d0f", sky: "#0c0d0f", horizon: "#1d2027",
  },
  light: {
    land: "#efebe2", water: "#b7cddc", green: "#d3dfc6", ground: "#e6e1d6", building: "#dcd6c9", wall: "#cfc8b9",
    minor: "#ffffff", major: "#ffffff", highway: "#f0d9a8", casing: "#d2cbbc", rail: "#bdb6a8", path: "#c9c1b1",
    text: "#4f4a41", textDim: "#746e62", halo: "#f7f4ee", sky: "#cfe0ee", horizon: "#efebe2",
  },
};

const GREEN = ["park", "forest", "wood", "nature_reserve", "national_park", "protected_area", "grass", "meadow", "golf_course", "cemetery", "garden", "recreation_ground", "pitch", "playground", "dog_park", "scrub", "wetland", "orchard"];
const GROUND = ["industrial", "commercial", "aerodrome", "railway", "school", "university", "college", "hospital", "pedestrian", "runway", "taxiway", "pier"];

const kind = (...k: string[]) => ["in", ["get", "kind"], ["literal", k]];
const width = (stops: number[]) => ["interpolate", ["exponential", 1.6], ["zoom"], ...stops];

const artPalettes: Record<MapArtLook, typeof PALETTE.light> = {
  engraved: { ...PALETTE.light, land: "#eee1c7", water: "#c9c4b3", minor: "#796d58", major: "#564939", highway: "#392e20", casing: "#ebd9b6", text: "#302815" },
  watercolour: { ...PALETTE.light, land: "#efe5d7", water: "#a4bccf", green: "#b5c8ad", building: "#d3b9aa", highway: "#c68d80" },
  blueprint: { ...PALETTE.dark, land: "#142d54", building: "#1c3c67", wall: "#356398", water: "#101e39", minor: "#8da7cd", major: "#adc7e6", highway: "#e2eaf7", text: "#eff5ff", textDim: "#b5cce7" },
  orbit: { ...PALETTE.trails, land: "#040405", minor: "#70512d", major: "#a77442", highway: "#edc375", casing: "#231810", text: "#deb985", textDim: "#9a7856" },
  woodblock: { ...PALETTE.light, land: "#e3c798", water: "#4a777b", green: "#718158", minor: "#564f31", major: "#766149", highway: "#b4583a", casing: "#242723" },
  milled: { ...PALETTE.light, land: "#b7bec5", wall: "#dce2e7", building: "#c1c9d0", water: "#898f97", minor: "#8b929a", major: "#666e78", highway: "#535d68", casing: "#969ea7" },
};

export function styleFor(requestedTiles: MapTiles, theme: Theme, info: MapInfo | null, origin: string, trails = false, art?: MapArtLook, globe?: GlobeLight) {
  const c = art ? { ...COLORS[theme], bg: artPalettes[art].land } : trails ? { ...COLORS.dark, bg: "#07080a" } : COLORS[theme];
  // Trails and map art use the street files stored on this PC.
  const tiles = trails || (art && requestedTiles !== "none") ? "local" : requestedTiles;
  if (tiles === "none" || !info?.roads) return { version: 8 as const, sources: {}, layers: [{ id: "bg", type: "background", paint: { "background-color": c.bg } }] };

  const sat = !trails && tiles === "satellite" && info.sat ? info.sat : null;
  // Over photos the names are always light on a dark edge, whatever the theme.
  const p = art ? artPalettes[art] : trails ? PALETTE.trails : PALETTE[theme];
  const label = sat ? { text: "#ffffff", dim: "#f1ede4", halo: "rgba(8,9,11,0.85)" } : { text: p.text, dim: p.textDim, halo: p.halo };
  const src = { source: "pm" };
  const road = (id: string, filter: unknown, color: string, stops: number[], minzoom: number, extra: object = {}) => ({
    id, type: "line", ...src, "source-layer": "roads", minzoom, filter,
    layout: { "line-cap": "round", "line-join": "round" },
    paint: { "line-color": color, "line-width": width(stops), ...extra },
  });

  const base: object[] = [
    { id: "bg", type: "background", paint: { "background-color": p.land } },
    { id: "landcover", type: "fill", ...src, "source-layer": "landcover", filter: kind("forest", "grassland", "scrub"), paint: { "fill-color": p.green, "fill-opacity": 0.7 } },
    { id: "ground", type: "fill", ...src, "source-layer": "landuse", filter: kind(...GROUND), paint: { "fill-color": p.ground } },
    { id: "green", type: "fill", ...src, "source-layer": "landuse", filter: kind(...GREEN), paint: { "fill-color": p.green } },
    { id: "water", type: "fill", ...src, "source-layer": "water", filter: ["==", ["geometry-type"], "Polygon"], paint: { "fill-color": p.water } },
    { id: "stream", type: "line", ...src, "source-layer": "water", minzoom: 12, filter: ["==", ["geometry-type"], "LineString"], paint: { "line-color": p.water, "line-width": width([12, 0.6, 16, 3]) } },
    { id: "building-flat", type: "fill", ...src, "source-layer": "buildings", minzoom: 13, maxzoom: 15, filter: ["==", ["geometry-type"], "Polygon"], paint: { "fill-color": p.building } },
    road("path", kind("path"), p.path, [14, 0.5, 18, 2.5], 14, { "line-dasharray": [2, 2] }),
    { id: "rail", type: "line", ...src, "source-layer": "roads", minzoom: 11, filter: kind("rail"), paint: { "line-color": p.rail, "line-width": width([11, 0.5, 16, 2]) } },
    road("minor-case", kind("minor_road"), p.casing, [13, 1.2, 16, 9, 19, 44], 13),
    road("major-case", kind("major_road"), p.casing, [9, 1, 13, 4.5, 16, 15, 19, 60], 9),
    road("highway-case", kind("highway"), p.casing, [6, 1.2, 12, 5, 16, 19, 19, 72], 6),
    road("minor", kind("minor_road"), p.minor, [12, 0.5, 13, 0.8, 16, 7, 19, 40], 12),
    road("major", kind("major_road"), p.major, [8, 0.5, 13, 3, 16, 12, 19, 54], 8),
    road("highway", kind("highway"), p.highway, [5, 0.6, 12, 3.4, 16, 16, 19, 66], 5),
    {
      id: "building-3d", type: "fill-extrusion", ...src, "source-layer": "buildings", minzoom: 15, filter: ["==", ["geometry-type"], "Polygon"],
      paint: {
        "fill-extrusion-color": ["interpolate", ["linear"], ["coalesce", ["get", "height"], 5], 0, p.building, 60, p.wall],
        "fill-extrusion-height": ["coalesce", ["get", "height"], 5],
        "fill-extrusion-base": ["coalesce", ["get", "min_height"], 0],
        "fill-extrusion-opacity": 0.92,
      },
    },
  ];

  if (globe) {
    // Snow Globe (work order 7 M): buildings stand 2.4 times taller than they are, a shadow lies beside each (longer toward evening, none at night), and after dark
    // a third of the buildings show lit windows (a warm colour picked from the building's own height, so the same buildings glow each time).
    const idx = base.findIndex((l) => (l as { id: string }).id === "building-3d");
    const hgt = ["coalesce", ["get", "height"], 5];
    const lit = ["<", ["%", ["*", hgt, 7.31], 3], 0.8];
    const b3d = base[idx] as { paint: Record<string, unknown>; minzoom: number };
    b3d.minzoom = 13;
    b3d.paint["fill-extrusion-height"] = ["*", hgt, 2.4];
    b3d.paint["fill-extrusion-base"] = ["*", ["coalesce", ["get", "min_height"], 0], 2.4];
    b3d.paint["fill-extrusion-opacity"] = 0.97;
    b3d.paint["fill-extrusion-vertical-gradient"] = true;
    if (globe === "night") b3d.paint["fill-extrusion-color"] = ["case", lit, "#a77f45", ["interpolate", ["linear"], hgt, 0, p.building, 60, p.wall]];
    else if (globe === "dusk") b3d.paint["fill-extrusion-color"] = ["case", lit, "#8a6c47", ["interpolate", ["linear"], hgt, 0, p.building, 60, p.wall]];
    const reach = globe === "night" ? 0 : globe === "dusk" ? 3 : 1.6; // pixels of shadow per metre of height
    if (reach > 0) {
      const sh = (id: string, lo: number, hi: number) => ({
        id, type: "fill", ...src, "source-layer": "buildings", minzoom: 13, filter: ["all", ["==", ["geometry-type"], "Polygon"], [">=", hgt, lo], ["<", hgt, hi]],
        paint: { "fill-color": "#000000", "fill-opacity": 0.32, "fill-translate": [Math.round(reach * ((lo + hi) / 2) * 0.6), Math.round(-reach * ((lo + hi) / 2) * 0.35)], "fill-translate-anchor": "map" },
      });
      base.splice(idx, 0, sh("shadow-low", 0, 8), sh("shadow-mid", 8, 20), sh("shadow-tall", 20, 400));
    }
  }

  const names: object[] = [
    {
      id: "road-name", type: "symbol", ...src, "source-layer": "roads", minzoom: trails ? 15 : 13, filter: ["all", kind("highway", "major_road", "minor_road"), ["has", "name"]],
      layout: { "symbol-placement": "line", "text-field": ["get", "name"], "text-font": ["Noto Sans Regular"], "text-size": ["interpolate", ["linear"], ["zoom"], 13, 10.5, 17, 13.5], "symbol-spacing": 320, "text-max-angle": 30 },
      paint: { "text-color": label.dim, "text-halo-color": label.halo, "text-halo-width": 1.6 },
    },
    {
      id: "road-ref", type: "symbol", ...src, "source-layer": "roads", minzoom: trails ? 10 : 8, maxzoom: 13, filter: ["all", kind("highway"), ["has", "ref"]],
      layout: { "symbol-placement": "line", "text-field": ["get", "ref"], "text-font": ["Noto Sans Medium"], "text-size": 10.5, "symbol-spacing": 400, "text-rotation-alignment": "viewport" },
      paint: { "text-color": label.dim, "text-halo-color": label.halo, "text-halo-width": 1.6 },
    },
    {
      id: "hood", type: "symbol", ...src, "source-layer": "places", minzoom: 12, filter: kind("neighbourhood", "macrohood"),
      layout: { "text-field": ["get", "name"], "text-font": ["Noto Sans Regular"], "text-size": 11.5, "text-letter-spacing": 0.04, "text-max-width": 7 },
      paint: { "text-color": label.dim, "text-halo-color": label.halo, "text-halo-width": 1.6 },
    },
    {
      id: "town", type: "symbol", ...src, "source-layer": "places", filter: kind("locality"),
      layout: {
        "text-field": ["get", "name"], "text-font": ["Noto Sans Medium"], "text-max-width": 8,
        "text-size": ["interpolate", ["linear"], ["zoom"], 5, ["case", [">=", ["coalesce", ["get", "population_rank"], 0], 10], 13, 10.5], 12, ["case", [">=", ["coalesce", ["get", "population_rank"], 0], 10], 20, 14]],
        "symbol-sort-key": ["-", 20, ["coalesce", ["get", "population_rank"], 0]],
      },
      paint: { "text-color": label.text, "text-halo-color": label.halo, "text-halo-width": 1.8 },
    },
  ];

  const sources: Record<string, object> = {
    pm: { type: "vector", tiles: [`${origin}/api/tiles/roads/{z}/{x}/{y}`], minzoom: 0, maxzoom: info.roads.maxzoom, attribution: "© OpenStreetMap" },
  };
  const layers = sat ? base.filter((l) => !(l as { id: string }).id.startsWith("building")) : [...base];
  if (sat) {
    sources.sat = { type: "raster", tiles: [`${origin}/api/tiles/sat/{z}/{x}/{y}`], tileSize: 512, minzoom: sat.minzoom, maxzoom: sat.maxzoom, bounds: sat.bounds, attribution: "Photos: City of Demo region, 2024" };
    // Photos sit above the street map, so the streets still show outside the city where there are no photos.
    layers.push({ id: "sat", type: "raster", source: "sat", paint: { "raster-fade-duration": 150, ...(theme === "dark" ? { "raster-brightness-max": 0.88, "raster-saturation": -0.12 } : {}) } });
  }
  layers.push(...names);
  return {
    version: 8 as const,
    glyphs: `${origin}/api/map-fonts/{fontstack}/{range}.pbf`,
    sources,
    layers,
    sky: { "sky-color": p.sky, "horizon-color": p.horizon, "fog-color": p.horizon, "fog-ground-blend": 0.6, "horizon-fog-blend": 0.6, "sky-horizon-blend": 0.7, "atmosphere-blend": 0 },
  };
}
