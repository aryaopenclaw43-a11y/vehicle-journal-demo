"use client";

import { useState, useTransition } from "react";

import { useRouter } from "next/navigation";

import { Btn, TextField } from "@/components/kit";
import { DEFAULT_RADIUS, MAX_RADIUS, MIN_RADIUS } from "@/lib/privacy-zones";
import { toast } from "@/lib/toast";

import { addZone, removeZone } from "./actions";

export function AddZoneForm({ sources }: { sources: { id: string; label: string }[] }) {
  const router = useRouter();
  const [source, setSource] = useState(sources[0]?.id ?? "manual");
  const [name, setName] = useState("");
  const [radius, setRadius] = useState(DEFAULT_RADIUS);
  const [lat, setLat] = useState("");
  const [lon, setLon] = useState("");
  const [pending, run] = useTransition();
  return (
    <form
      className="grid gap-3"
      onSubmit={(event) => {
        event.preventDefault();
        run(async () => {
          const manual = source === "manual";
          const result = await addZone(source, name, radius, manual ? Number(lat) : undefined, manual ? Number(lon) : undefined);
          if (result.ok) { toast.success(result.message); setName(""); setLat(""); setLon(""); } else toast.error(result.message);
          router.refresh();
        });
      }}
    >
      <label className="grid gap-1 text-sm">Centre the circle on
        <select className="min-h-11 rounded-lg bg-surface-2 px-3" value={source} onChange={(event) => setSource(event.target.value)}>
          {sources.map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}
        </select>
      </label>
      {source === "manual" && (
        <div className="grid gap-3 sm:grid-cols-2">
          <TextField label="Latitude" inputMode="decimal" placeholder="0.006" value={lat} onChange={(event) => setLat(event.target.value)} />
          <TextField label="Longitude" inputMode="decimal" placeholder="-0.006" value={lon} onChange={(event) => setLon(event.target.value)} />
        </div>
      )}
      <TextField label="Name for this zone" placeholder="Home, a friend's house" maxLength={40} value={name} onChange={(event) => setName(event.target.value)} />
      <label className="grid gap-1 text-sm">Radius: {radius} m
        <input type="range" min={MIN_RADIUS} max={MAX_RADIUS} step={10} value={radius} onChange={(event) => setRadius(Number(event.target.value))} aria-label="Radius in metres" />
      </label>
      <div><Btn type="submit" variant="primary" disabled={pending || !name.trim() || (source === "manual" && (!lat.trim() || !lon.trim()))}>Protect this place</Btn></div>
    </form>
  );
}

export function RemoveZone({ id, name }: { id: string; name: string }) {
  const router = useRouter();
  const [pending, run] = useTransition();
  return (
    <Btn disabled={pending} aria-label={`Remove zone ${name}`} onClick={() => run(async () => {
      const result = await removeZone(id);
      if (result.ok) toast.success(result.message); else toast.error(result.message);
      router.refresh();
    })}>Remove</Btn>
  );
}
