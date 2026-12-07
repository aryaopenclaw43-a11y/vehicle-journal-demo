"use client";

import { Palette } from "lucide-react";
import { useRef, useState } from "react";
import { Sheet } from "@/components/kit";
import { WorldsPanel } from "../settings/worlds/panel";

export function ThemeButton() {
  const [open, setOpen] = useState(false);
  const trigger = useRef<HTMLButtonElement>(null);
  return <>
    <button type="button" aria-haspopup="dialog" ref={trigger} onClick={() => setOpen(true)} className="press inline-flex min-h-11 items-center gap-2 rounded-xl px-3 hover:bg-surface-2">
      <Palette size={18} aria-hidden /> Theme
    </button>
    <Sheet open={open} onOpenChange={setOpen} title="Dashboard theme" className="md:w-[660px]" onCloseAutoFocus={(event) => { event.preventDefault(); trigger.current?.focus(); }}>
      <p className="mb-3 text-sm text-text-2">Choose a look for this browser. Your pages stay in the same places.</p>
      <WorldsPanel />
    </Sheet>
  </>;
}
