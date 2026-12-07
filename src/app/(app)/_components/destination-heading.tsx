"use client";

import { useEffect, useRef } from "react";

export function DestinationHeading({ id, label, focus }: { id: string; label: string; focus: boolean }) {
  const element = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    if (focus) element.current?.focus();
  }, [focus]);
  return <span ref={element} id={id} tabIndex={-1} data-destination-heading className="scroll-mt-40">{label}</span>;
}
