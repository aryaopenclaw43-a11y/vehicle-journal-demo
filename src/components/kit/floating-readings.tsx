"use client";

import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { createPortal } from "react-dom";

import { isDiscreetNow, readHideAmounts, useDiscreet, useHideAmounts } from "@/lib/motion-pref";

type DocumentPiP = { requestWindow(options: { width: number; height: number }): Promise<Window> };
type Reading = { label: string; value: string };
type FloatingWindow = { window: Window; container: HTMLElement };

function pictureInPicture() {
  return (window as Window & { documentPictureInPicture?: DocumentPiP }).documentPictureInPicture;
}
const supported = () => typeof pictureInPicture()?.requestWindow === "function";
const noopSubscribe = () => () => undefined;
const demoCookie = () => document.cookie.split(/;\s*/).includes("demo=1");

const WINDOW_STYLE = `
  :root { color-scheme: dark; font: 14px/1.4 system-ui, sans-serif; background: #151b23; color: #f4f5f6; }
  body { margin: 0; }
  main { padding: 14px 16px; }
  header { display: flex; align-items: center; justify-content: space-between; gap: 10px; }
  h1 { font-size: 18px; margin: 0; }
  button { font: inherit; color: inherit; background: #222c38; border: 1px solid #566475; border-radius: 7px; min-height: 40px; padding-inline: 12px; cursor: pointer; }
  button:hover { background: #303f4f; }
  button:focus-visible { outline: 2px solid #a2ddff; outline-offset: 2px; }
  p { color: #c1cbd7; margin: 5px 0 0; }
  dl { display: grid; gap: 0; margin: 7px 0 0; }
  dl div { display: flex; flex-wrap: wrap; align-items: baseline; justify-content: space-between; gap: 4px 10px; padding-block: 6px; border-bottom: 1px solid #35414e; }
  dt { color: #c1cbd7; }
  dd { margin: 0; font-weight: 650; font-variant-numeric: tabular-nums; }
`;

/** Keeps the source card mounted and renders only its selected readings into the native window. */
export function FloatingReadings({ title, rows, note, financial = false, className }: {
  title: string;
  rows: readonly Reading[];
  note?: string;
  financial?: boolean;
  className?: string;
}) {
  const available = useSyncExternalStore(noopSubscribe, supported, () => false);
  const discreet = useDiscreet();
  const hideAmounts = useHideAmounts();
  const hiddenFinancials = financial && hideAmounts;
  const demo = available && demoCookie();
  const allowed = !discreet && !hiddenFinancials && !demo;
  const trigger = useRef<HTMLButtonElement>(null);
  const active = useRef<Window | null>(null);
  const requestId = useRef(0);
  const opening = useRef(false);
  const [session, setSession] = useState<FloatingWindow | null>(null);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState(false);

  const dispose = useCallback(() => {
    requestId.current += 1;
    opening.current = false;
    const popup = active.current;
    active.current = null;
    popup?.close();
  }, []);

  const reset = useCallback(() => {
    dispose();
    setSession(null);
    setPending(false);
    setError(false);
  }, [dispose]);

  useEffect(() => {
    window.addEventListener("pagehide", reset);
    return () => { window.removeEventListener("pagehide", reset); dispose(); };
  }, [dispose, reset]);

  useEffect(() => { if (!allowed) reset(); }, [allowed, reset]);

  async function open() {
    const api = pictureInPicture();
    if (!api || !allowed || opening.current) return;
    if (active.current && !active.current.closed) {
      active.current.close();
      return;
    }

    const id = ++requestId.current;
    opening.current = true;
    setPending(true);
    setError(false);
    let popup: Window | undefined;
    try {
      popup = await api.requestWindow({ width: 340, height: Math.max(210, 106 + rows.length * 35) });
      if (requestId.current !== id || isDiscreetNow() || demoCookie() || (financial && readHideAmounts())) {
        popup.close();
        return;
      }
      const doc = popup.document;
      doc.title = `${title} · Model 3 Journal`;
      doc.documentElement.lang = "en-CA";
      const style = doc.createElement("style");
      style.textContent = WINDOW_STYLE;
      doc.head.append(style);
      const container = doc.createElement("div");
      doc.body.append(container);
      const current = popup;
      active.current = current;
      current.addEventListener("pagehide", () => {
        if (active.current !== current) return;
        active.current = null;
        setSession(null);
        trigger.current?.focus({ preventScroll: true });
      }, { once: true });
      setSession({ window: current, container });
    } catch {
      popup?.close();
      if (requestId.current === id) setError(true);
    } finally {
      if (requestId.current === id) {
        opening.current = false;
        setPending(false);
      }
    }
  }

  if (!available || !allowed) return null;
  return (
    <div className={className}>
      <button ref={trigger} type="button" onClick={() => void open()} disabled={pending}
        aria-label={`${session ? "Close" : "Pop out"} ${title}`} aria-expanded={Boolean(session)}
        className="press inline-flex min-h-11 items-center rounded-lg border px-3 text-sm font-medium text-champagne hover:bg-surface-2 disabled:opacity-60">
        {session ? "Close pop-out" : pending ? "Opening…" : "Pop out"}
      </button>
      {error && <p role="status" className="mt-1 text-sm text-text-2">Couldn’t open Picture-in-Picture. Try again.</p>}
      {session && createPortal(
        <main aria-label={title}>
          <header><h1>{title}</h1><button type="button" onClick={() => session.window.close()}>Close</button></header>
          {note && <p>{note}</p>}
          <dl>{rows.map(({ label, value }) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl>
        </main>,
        session.container,
      )}
    </div>
  );
}
