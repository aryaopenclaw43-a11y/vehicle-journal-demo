"use client";

import { Btn, Card, Switch } from "@/components/kit";
import { setWorld } from "@/lib/worlds";
import { setHiddenViews, setTouch, TOUCHES, tryAllTouches, useHiddenViews, useTouches } from "@/lib/touches";

import { VIEWS } from "../../_views/registry";

const OPTIONAL_VIEWS = VIEWS.filter((v) => v.name !== "map" && v.name !== "board");

export function SimplePanel() {
  const hidden = useHiddenViews();
  const { on } = useTouches();
  const simple = () => {
    setHiddenViews(OPTIONAL_VIEWS.map((v) => v.name));
    tryAllTouches(null);
    setWorld("none");
    for (const t of TOUCHES) setTouch(t.id, false);
  };
  const everything = () => setHiddenViews([]);
  return (
    <>
      <div className="flex flex-wrap gap-2">
        <Btn onClick={simple}>Simple</Btn>
        <Btn onClick={everything}>Everything</Btn>
      </div>
      <Card title="Views in Browse" subtitle={`${hidden.length} hidden`}>
        <ul className="grid gap-1">
          {OPTIONAL_VIEWS.map((v) => {
            const shown = !hidden.includes(v.name);
            return (
              <li key={v.name} className="flex min-h-11 items-center justify-between gap-3">
                <span>
                  <span className="font-medium">{v.label}</span> <span className="t-footnote text-text-2">{v.line}</span>
                </span>
                <Switch checked={shown} onCheckedChange={(x) => setHiddenViews(x ? hidden.filter((n) => n !== v.name) : [...hidden, v.name])} aria-label={`Show ${v.label}`} />
              </li>
            );
          })}
        </ul>
      </Card>
      <Card title="Touches">
        <ul className="grid gap-1">
          {TOUCHES.map((t) => (
            <li key={t.id} className="flex min-h-11 items-center justify-between gap-3">
              <span>
                <span className="font-medium">{t.label}</span> <span className="t-footnote text-text-2">{t.line}</span>
              </span>
              <Switch checked={on.has(t.id)} onCheckedChange={(x) => setTouch(t.id, x)} aria-label={`Show ${t.label}`} />
            </li>
          ))}
        </ul>
      </Card>
      <p className="t-footnote text-text-2">Open Dashboard cards to edit your cards. Use Theme in the header to change the artwork and colours.</p>
    </>
  );
}
