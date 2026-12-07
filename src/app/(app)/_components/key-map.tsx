"use client";

import { useEffect, useState } from "react";

import { Sheet } from "@/components/kit";
import { SHORTCUTS } from "@/lib/shortcuts";

/** The Key map (work order 8, item 129): press ? anywhere (outside a text box) for every keyboard shortcut, from the one list in `src/lib/shortcuts.ts`. */
export function KeyMap() {
  const [open, setOpen] = useState(false);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "?" || e.ctrlKey || e.metaKey || e.altKey) return;
      if (e.target instanceof Element && e.target.closest("input, textarea, select, [contenteditable=true]")) return;
      e.preventDefault();
      setOpen((o) => !o);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);
  return (
    <Sheet open={open} onOpenChange={setOpen} title="Keyboard shortcuts" className="md:w-[520px]">
      <div className="grid gap-5">
        {SHORTCUTS.map((g) => (
          <section key={g.group} aria-label={g.group}>
            <h3 className="t-headline mb-2">{g.group}</h3>
            <dl className="grid gap-1.5">
              {g.items.map((s) => (
                <div key={s.keys} className="flex flex-wrap items-baseline justify-between gap-x-4 border-b py-1.5 text-sm">
                  <dt>
                    <kbd className="rounded-md border bg-surface-2 px-1.5 py-0.5 font-mono text-xs">{s.keys}</kbd>
                  </dt>
                  <dd className="text-text-2">{s.does}</dd>
                </div>
              ))}
            </dl>
          </section>
        ))}
      </div>
    </Sheet>
  );
}
