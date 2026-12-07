"use client";

import { useTouches } from "@/lib/touches";

/** A red PAID stamp (Touch). The payments listed are those already due, so each one is paid. */
export function PaidStamp() {
  const { on } = useTouches();
  return on.has("paid-stamps") ? <span className="paid-stamp">PAID</span> : null;
}
