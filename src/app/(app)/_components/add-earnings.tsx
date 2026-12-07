"use client";

import { useState } from "react";

import { Plus } from "lucide-react";

import { Btn } from "@/components/kit/button";

import { EarningsSheet } from "../money/_components/entry-sheets";

/** Primary action on Home: opens the earnings form in a sheet. */
export function AddEarningsButton({ today, className }: { today: string; className?: string }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Btn variant="primary" className={className} onClick={() => setOpen(true)}>
        <Plus aria-hidden />
        Add Uber earnings
      </Btn>
      <EarningsSheet open={open} onOpenChange={setOpen} today={today} />
    </>
  );
}
