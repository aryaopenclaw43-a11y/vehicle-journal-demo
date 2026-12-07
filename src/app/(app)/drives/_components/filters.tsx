"use client";

import { useState } from "react";

import { usePathname, useRouter, useSearchParams } from "next/navigation";

import { SlidersHorizontal, X } from "lucide-react";

import { Btn, NumberField, SelectMenu, Sheet, TextField } from "@/components/kit";

const KEYS = ["tag", "place", "kmMin", "kmMax", "tMin", "tMax"] as const;
const TAGS = [
  { value: "", label: "Any tag" },
  { value: "uber", label: "Uber" },
  { value: "family", label: "Family" },
  { value: "personal", label: "Personal" },
  { value: "none", label: "Untagged" },
];

/** Item 34: filters by tag, place, distance and temperature. They live in the address, so a view can be bookmarked. */
export function DriveFilters() {
  const sp = useSearchParams();
  const router = useRouter();
  const path = usePathname();
  const [open, setOpen] = useState(false);
  const [tag, setTag] = useState(sp.get("tag") ?? "");
  const active = KEYS.filter((k) => sp.get(k));

  function apply(form: HTMLFormElement) {
    const q = new URLSearchParams(sp.toString());
    for (const k of KEYS) q.delete(k);
    const fd = new FormData(form);
    for (const k of KEYS) {
      const v = k === "tag" ? tag : String(fd.get(k) ?? "").trim();
      if (v) q.set(k, v);
    }
    router.push(`${path}?${q}`, { scroll: false });
    setOpen(false);
  }
  function clear() {
    const q = new URLSearchParams(sp.toString());
    for (const k of KEYS) q.delete(k);
    setTag("");
    router.push(`${path}?${q}`, { scroll: false });
  }

  return (
    <>
      <Btn onClick={() => setOpen(true)}>
        <SlidersHorizontal aria-hidden />
        Filters{active.length ? ` (${active.length})` : ""}
      </Btn>
      {active.length > 0 && (
        <Btn variant="plain" onClick={clear}>
          <X aria-hidden />
          Clear filters
        </Btn>
      )}
      <Sheet open={open} onOpenChange={setOpen} title="Filter drives">
        {open && (
          <form
            className="flex flex-col gap-4"
            onSubmit={(e) => {
              e.preventDefault();
              apply(e.currentTarget);
            }}
          >
            <div className="flex flex-col gap-1.5">
              <span className="t-subhead text-text-2">Tag</span>
              <SelectMenu label="Tag" value={tag} onChange={setTag} options={TAGS} className="w-full" />
            </div>
            <TextField label="Place (start or end)" name="place" defaultValue={sp.get("place") ?? ""} placeholder="Home, airport, a street" />
            <div className="grid grid-cols-2 gap-3">
              <NumberField label="From" unit="km" name="kmMin" defaultValue={sp.get("kmMin") ?? ""} />
              <NumberField label="To" unit="km" name="kmMax" defaultValue={sp.get("kmMax") ?? ""} />
              <NumberField label="Colder than" unit="°C" name="tMax" defaultValue={sp.get("tMax") ?? ""} />
              <NumberField label="Warmer than" unit="°C" name="tMin" defaultValue={sp.get("tMin") ?? ""} />
            </div>
            <div className="flex gap-2">
              <Btn className="flex-1" onClick={() => setOpen(false)}>
                Cancel
              </Btn>
              <Btn type="submit" variant="primary" className="flex-1">
                Apply
              </Btn>
            </div>
          </form>
        )}
      </Sheet>
    </>
  );
}
