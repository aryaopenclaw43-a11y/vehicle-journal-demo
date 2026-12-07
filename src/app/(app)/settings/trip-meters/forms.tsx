"use client";

import { useState, useTransition } from "react";

import { useRouter } from "next/navigation";

import { Btn, TextField } from "@/components/kit";
import { toast } from "@/lib/toast";

import { deleteMeter, resetMeter, startMeter } from "./actions";

type Result = { ok: boolean; message: string };

function useAct() {
  const router = useRouter();
  const [pending, run] = useTransition();
  const act = (task: () => Promise<Result>, after?: () => void) => run(async () => {
    const result = await task();
    if (result.ok) { toast.success(result.message); after?.(); } else toast.error(result.message);
    router.refresh();
  });
  return { pending, act };
}

export function StartForm() {
  const [name, setName] = useState("");
  const { pending, act } = useAct();
  return (
    <form className="flex flex-wrap items-end gap-2" onSubmit={(event) => { event.preventDefault(); act(() => startMeter(name), () => setName("")); }}>
      <div className="min-w-[14rem] flex-1"><TextField label="Name a new meter" placeholder="Since new tires" maxLength={40} value={name} onChange={(event) => setName(event.target.value)} /></div>
      <Btn type="submit" variant="primary" disabled={pending || !name.trim()}>Start meter</Btn>
    </form>
  );
}

export function MeterButtons({ id, name }: { id: string; name: string }) {
  const { pending, act } = useAct();
  return (
    <div className="flex flex-wrap gap-2">
      <Btn disabled={pending} aria-label={`Reset ${name}`} onClick={() => act(() => resetMeter(id))}>Reset</Btn>
      <Btn variant="destructive" disabled={pending} aria-label={`Delete ${name}`} onClick={() => act(() => deleteMeter(id))}>Delete</Btn>
    </div>
  );
}
