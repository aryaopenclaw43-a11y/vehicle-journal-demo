"use client";

import { useMemo, useRef, useState } from "react";

import { usePathname, useSearchParams } from "next/navigation";

import { Check, Copy, Smartphone } from "lucide-react";

import { Sheet } from "@/components/kit";
import { useDiscreet } from "@/lib/motion-pref";
import { phoneLink } from "@/lib/phone-link";
import { encodeQr, qrPath } from "@/lib/qr";

/**
 * Send to phone (work order 8, item 128): a QR code and a copyable link for the current page on the local demo.
 * Encoding is local. If it fails, the address is still shown as text.
 */
export function SendToPhone() {
  const path = usePathname();
  const params = useSearchParams();
  const discreet = useDiscreet();
  const [open, setOpen] = useState(false);
  const [copied, setCopied] = useState<"yes" | "no" | null>(null);
  const field = useRef<HTMLInputElement>(null);

  const { url, trimmed } = useMemo(() => phoneLink(path, params.toString(), discreet), [path, params, discreet]);
  const qr = useMemo(() => {
    if (!open) return null;
    try {
      return qrPath(encodeQr(url));
    } catch {
      return "failed" as const;
    }
  }, [open, url]);

  async function copy() {
    try {
      await navigator.clipboard.writeText(url);
      setCopied("yes");
    } catch {
      field.current?.focus();
      field.current?.select();
      setCopied("no");
    }
  }

  return (
    <>
      <button
        type="button"
        aria-label="Send to phone"
        title="Send to phone"
        onClick={() => {
          setCopied(null);
          setOpen(true);
        }}
        className="press hidden size-11 shrink-0 place-items-center rounded-full text-text-2 hover:bg-surface-3 lg:grid"
      >
        <Smartphone className="size-[22px]" strokeWidth={1.75} aria-hidden />
      </button>
      <Sheet open={open} onOpenChange={setOpen} title="Send to phone">
        <div className="grid gap-4">
          <p className="text-sm text-text-2">Scan with the phone camera, or copy the link. The standalone demo is available on this computer.</p>
          {qr && qr !== "failed" ? (
            <svg
              role="img"
              aria-label={`QR code for ${url}`}
              viewBox={`0 0 ${qr.box} ${qr.box}`}
              shapeRendering="crispEdges"
              className="mx-auto w-full max-w-[260px] rounded-xl"
            >
              <rect width={qr.box} height={qr.box} fill="#fff" />
              <path d={qr.d} fill="#000" />
            </svg>
          ) : qr === "failed" ? (
            <p role="status" className="rounded-xl border border-warn/60 p-3 text-sm">The QR code could not be made. Use the link below.</p>
          ) : null}
          <label className="grid gap-1.5 text-sm">
            <span className="text-text-2">Link</span>
            <input ref={field} readOnly value={url} onFocus={(e) => e.currentTarget.select()} className="min-h-11 w-full rounded-xl border bg-surface-2 px-3 font-mono text-xs" />
          </label>
          <button type="button" onClick={copy} className="press inline-flex min-h-11 items-center justify-center gap-2 rounded-full border px-4 text-sm font-medium hover:bg-surface-3">
            {copied === "yes" ? <Check className="size-[18px]" aria-hidden /> : <Copy className="size-[18px]" aria-hidden />}
            Copy link
          </button>
          <p role="status" className="min-h-5 text-sm text-text-2">
            {copied === "yes" ? "Link copied." : copied === "no" ? "Copying was blocked. The link is selected, so press Ctrl+C." : ""}
          </p>
          {trimmed && <p className="text-sm text-text-2">Privacy or Demo is on, so this link opens the page without its filters, dates or amounts.</p>}
        </div>
      </Sheet>
    </>
  );
}
