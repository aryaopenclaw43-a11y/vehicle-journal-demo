"use client";

import { useEffect, useState } from "react";

import { SelectMenu } from "@/components/kit";
import type { MapTiles } from "@/components/map/journal-map";
import { LazyMap } from "@/components/map/lazy-map";

export function HeatView({ years, tiles, theme }: { years: number[]; tiles: MapTiles; theme: "dark" | "light" }) {
  const [year, setYear] = useState("all");
  const [tag, setTag] = useState("all");
  const [cells, setCells] = useState<{ lon: number; lat: number; n: number }[]>([]);
  const [state, setState] = useState<"loading" | "ok" | "error">("loading");

  useEffect(() => {
    let dead = false;
    setState("loading");
    const q = new URLSearchParams({ ...(year !== "all" ? { year } : {}), ...(tag !== "all" ? { tag } : {}) });
    fetch(`/api/drives/heat?${q}`)
      .then((r) => (r.ok ? r.json() : Promise.reject()))
      .then((j: { cells: { lon: number; lat: number; n: number }[] }) => {
        if (!dead) {
          setCells(j.cells);
          setState("ok");
        }
      })
      .catch(() => !dead && setState("error"));
    return () => {
      dead = true;
    };
  }, [year, tag]);

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-3">
        <SelectMenu label="Year" value={year} onChange={setYear} options={[{ value: "all", label: "All years" }, ...years.map((y) => ({ value: String(y), label: String(y) }))]} />
        <SelectMenu
          label="Tag"
          value={tag}
          onChange={setTag}
          options={[
            { value: "all", label: "All tags" },
            { value: "uber", label: "Uber" },
            { value: "family", label: "Family" },
            { value: "personal", label: "Personal" },
            { value: "none", label: "Untagged" },
          ]}
        />
        <span className="t-footnote text-text-2" aria-live="polite">
          {state === "loading" ? "Loading" : state === "error" ? "Couldn't load the map data." : `${cells.length.toLocaleString("en-CA")} map cells`}
        </span>
      </div>
      <LazyMap car={null} heat={cells} trailsDefault follow={false} tiles={tiles} theme={theme} label="Heat map of every drive" className="h-[calc(100dvh-16rem)] min-h-[360px] rounded-[20px]" />
    </div>
  );
}
