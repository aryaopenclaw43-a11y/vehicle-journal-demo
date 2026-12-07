"use client";

import { useEffect } from "react";

import { useDemo, useHideAmounts, usePrivacy } from "@/lib/motion-pref";

// A fixed, made-up factor. Amounts are scaled and rounded to whole dollars; nothing is stored differently.
const FACTOR = 0.83;
const MONEY = /([−-]?)\$\s?(\d[\d,]*(?:\.\d+)?)/g;
const STREET = /\b\d{1,5}(?:-\d{1,5})? [A-Z][A-Za-z]+(?: [A-Z][A-Za-z]+)* (?:Street|St|Avenue|Ave|Road|Rd|Drive|Dr|Boulevard|Blvd|Way|Crescent|Cres|Lane|Place|Court|Bay|Trail|Highway|Hwy)\b/g;
const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/**
 * Demo mode, the display layer: while on, dollar amounts are scaled by a fixed factor and rounded, and place names and
 * street addresses become "Home", "Work" or "Place 3". It works on the text that is shown, never on the data. Maps and
 * anything marked private are hidden by the privacy class that the app already has. Saving is refused by the server.
 * `places` lists the saved place names (Home first, then the school or work place) and the most visited destinations.
 */
export function DemoMode({ places }: { places: string[] }) {
  const demo = useDemo();
  const hide = useHideAmounts();
  const privacy = usePrivacy();
  const skipMoney = hide || privacy; // already shown as dots

  useEffect(() => {
    document.documentElement.classList.toggle("demo", demo);
    return () => document.documentElement.classList.remove("demo");
  }, [demo]);

  useEffect(() => {
    if (!demo) return;
    const names = [...new Set(places.filter((p) => p && p.length > 1))].sort((a, b) => b.length - a.length);
    const label = (n: number, name: string) => (n === 0 && /home/i.test(name) ? "Home" : n === 1 ? "Work" : `Place ${n + 1}`);
    const map = new Map(names.map((n, i) => [n, label(i, n)]));
    const nameRe = names.length ? new RegExp(`(${names.map(esc).join("|")})`, "g") : null;
    let streets = 0;
    const changed = new Map<Text, string>();
    let busy = false;

    const rewrite = (t: string) => {
      let out = t;
      if (!skipMoney && out.includes("$")) out = out.replace(MONEY, (_, sign: string, v: string) => `${sign}$${Math.round(Number(v.replace(/,/g, "")) * FACTOR).toLocaleString("en-CA")}`);
      if (nameRe) out = out.replace(nameRe, (m) => map.get(m) ?? m);
      out = out.replace(STREET, () => `Place ${names.length + ++streets}`);
      return out;
    };
    const apply = (node: Text) => {
      const t = node.nodeValue ?? "";
      const o = rewrite(t);
      if (o !== t) {
        changed.set(node, t);
        node.nodeValue = o;
      }
    };
    const sweep = (root: Node) => {
      const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, {
        acceptNode: (n) => {
          const p = n.parentElement;
          return !p || ["SCRIPT", "STYLE", "TEXTAREA", "INPUT"].includes(p.tagName) ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT;
        },
      });
      const found: Text[] = [];
      for (let n = w.nextNode(); n; n = w.nextNode()) found.push(n as Text);
      for (const n of found) apply(n);
    };
    const run = (fn: () => void) => {
      busy = true;
      mo.disconnect();
      fn();
      mo.observe(document.body, { childList: true, subtree: true, characterData: true });
      busy = false;
    };
    const mo = new MutationObserver((list) => {
      if (busy) return;
      run(() => {
        for (const m of list) {
          if (m.type === "characterData") {
            changed.delete(m.target as Text);
            apply(m.target as Text);
          } else {
            for (const node of m.addedNodes) sweep(node);
          }
        }
      });
    });
    // A short timer, not a frame callback: it also runs when the page is in a background tab.
    let timer = 0;
    const start = () => {
      timer = window.setTimeout(() => run(() => sweep(document.body)), 300);
    };
    if (document.readyState === "complete") start();
    else window.addEventListener("load", start, { once: true });
    return () => {
      window.removeEventListener("load", start);
      window.clearTimeout(timer);
      mo.disconnect();
      for (const [n, original] of changed) if (n.isConnected) n.nodeValue = original;
    };
  }, [demo, skipMoney, places]);

  return null;
}
