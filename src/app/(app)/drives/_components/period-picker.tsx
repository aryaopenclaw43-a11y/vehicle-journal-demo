"use client";

import { useState } from "react";

import { useRouter } from "next/navigation";

import { MoreHorizontal } from "lucide-react";

import { Btn, DatePicker, Menu, MenuItem, Segmented, Sheet } from "@/components/kit";

const OPTIONS = [
  { value: "today", label: "Today" },
  { value: "2d", label: "2 days" },
  { value: "1w", label: "Week" },
  { value: "1m", label: "Month" },
];

/** Period as a segmented control; "Custom" lives in a "…" menu that opens the date-range picker. */
export function PeriodPicker({ period, from, to, base, custom }: { period: string; from: string; to: string; base: string; custom?: boolean }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [a, setA] = useState(from);
  const [b, setB] = useState(to);
  const go = (q: string) => router.push(`${base}${q}`, { scroll: false });

  return (
    <div className="flex items-center gap-1">
      <Segmented label="Period" value={custom ? "" : period} onChange={(v) => go(`?p=${v}`)} options={OPTIONS} className="w-72 max-w-full" />
      <Menu
        trigger={
          <button type="button" aria-label="More periods" className="press grid size-11 shrink-0 place-items-center rounded-full text-text-2 hover:bg-surface-3">
            <MoreHorizontal className="size-[22px]" strokeWidth={1.75} aria-hidden />
          </button>
        }
      >
        <MenuItem onSelect={() => setOpen(true)}>Custom range</MenuItem>
      </Menu>
      <Sheet open={open} onOpenChange={setOpen} title="Custom range">
        <div className="flex flex-col gap-4">
          <div className="grid grid-cols-2 gap-3">
            <DatePicker label="From" value={a} onChange={setA} />
            <DatePicker label="To" value={b} onChange={setB} />
          </div>
          <div className="flex gap-2">
            <Btn className="flex-1" onClick={() => setOpen(false)}>
              Cancel
            </Btn>
            <Btn
              variant="primary"
              className="flex-1"
              onClick={() => {
                setOpen(false);
                go(`?p=custom&from=${a}&to=${b}`);
              }}
            >
              Show
            </Btn>
          </div>
        </div>
      </Sheet>
    </div>
  );
}
