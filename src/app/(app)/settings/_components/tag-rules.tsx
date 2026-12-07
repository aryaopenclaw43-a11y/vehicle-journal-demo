"use client";

import { useActionState, useEffect, useState, useTransition } from "react";

import { Plus, Wand2 } from "lucide-react";
import { toast } from "@/lib/toast";

import { Btn, EmptyState, List, Row, RowMenu, Segmented, Sheet, Switch, TextField } from "@/components/kit";
import { Card } from "@/components/kit/card";
import { FIELD_BOX } from "@/components/kit/fields";
import { cn } from "@/lib/cn";
import type { Rule } from "@/server/tag-rules";

import { deleteRule, previewRuleAction, saveRule, setRuleEnabled } from "../../drives/actions";

const DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const TAGS = [
  { value: "uber", label: "Uber" },
  { value: "family", label: "Family" },
  { value: "personal", label: "Personal" },
];
const TAG_LABEL: Record<string, string> = { uber: "Uber", family: "Family", personal: "Personal" };
const dayText = (d: number[]) => (d.length === 7 ? "every day" : d.length === 5 && !d.includes(0) && !d.includes(6) ? "weekdays" : d.map((x) => DAYS[x]).join(", "));

/** Item 32: rules like "drives that start at [place] between [times] on [days] are [tag]". */
export function TagRules({ rules }: { rules: Rule[] }) {
  const [edit, setEdit] = useState<Rule | "new" | null>(null);
  const [, start] = useTransition();
  return (
    <div className="flex flex-col gap-4">
      <Card
        title="Automatic tags"
        subtitle="Untagged drives that match a rule are tagged for you. A tag you set by hand is never changed."
        footer={
          <Btn variant="primary" onClick={() => setEdit("new")}>
            <Plus aria-hidden />
            Add rule
          </Btn>
        }
      >
        {rules.length === 0 ? (
          <EmptyState icon={Wand2}>No rules yet. A rule could tag every weekday-morning drive from home to work.</EmptyState>
        ) : (
          <List className="[&>div]:rounded-none [&>div]:border-0 [&>div]:bg-transparent">
            {rules.map((r) => (
              <Row
                key={r.id}
                label={r.name}
                sub={`From "${r.place}" ${r.from_time}–${r.to_time}, ${dayText(r.days)} → ${TAG_LABEL[r.tag]}`}
                right={
                  <>
                    <Switch
                      aria-label={`Rule ${r.name} on`}
                      checked={r.enabled}
                      onCheckedChange={(on) =>
                        start(async () => {
                          const res = await setRuleEnabled(r.id, on);
                          if (res.ok) toast.success("Saved");
                          else toast.error(res.message);
                        })
                      }
                    />
                    <RowMenu
                      label={`rule ${r.name}`}
                      onEdit={() => setEdit(r)}
                      onDelete={() =>
                        start(async () => {
                          const res = await deleteRule(r.id);
                          if (res.ok) toast.success("Removed");
                          else toast.error(res.message);
                        })
                      }
                    />
                  </>
                }
                chevron={false}
              />
            ))}
          </List>
        )}
      </Card>
      <Sheet open={edit !== null} onOpenChange={(o) => !o && setEdit(null)} title={edit === "new" ? "New rule" : "Edit rule"}>
        {edit && <RuleForm rule={edit === "new" ? null : edit} onDone={() => setEdit(null)} />}
      </Sheet>
    </div>
  );
}

function RuleForm({ rule, onDone }: { rule: Rule | null; onDone: () => void }) {
  const [state, action, pending] = useActionState(saveRule, null);
  const [days, setDays] = useState<number[]>(rule?.days ?? [1, 2, 3, 4, 5]);
  const [tag, setTag] = useState<string>(rule?.tag ?? "uber");
  const [prev, setPrev] = useState<{ count: number; tagged: number; sample: string[] } | string | null>(null);
  useEffect(() => {
    if (state?.ok) {
      toast.success(state.message);
      onDone();
    }
  }, [state, onDone]);

  async function preview(form: HTMLFormElement | null) {
    if (!form) return;
    const fd = new FormData(form);
    fd.set("days", days.join(","));
    fd.set("tag", tag);
    const r = await previewRuleAction(fd);
    setPrev(r.ok ? r : r.message);
  }

  return (
    <form
      action={(fd) => {
        fd.set("days", days.join(","));
        fd.set("tag", tag);
        return action(fd);
      }}
      className="flex flex-col gap-4"
    >
      {rule && <input type="hidden" name="id" value={rule.id} />}
      <TextField label="Name" name="name" defaultValue={rule?.name ?? ""} placeholder="Weekday commute" />
      <TextField label="Drives that start at" name="place" defaultValue={rule?.place ?? ""} required help="Part of the place name is enough, for example Home or Airport." />
      <div className="grid grid-cols-2 gap-3">
        <label className="t-subhead flex flex-col gap-1.5 text-text-2">
          From
          <input type="time" name="from_time" defaultValue={rule?.from_time ?? "06:00"} required className={cn(FIELD_BOX, "tabular-nums")} />
        </label>
        <label className="t-subhead flex flex-col gap-1.5 text-text-2">
          To
          <input type="time" name="to_time" defaultValue={rule?.to_time ?? "10:00"} required className={cn(FIELD_BOX, "tabular-nums")} />
        </label>
      </div>
      <fieldset>
        <legend className="t-subhead mb-1.5 text-text-2">On these days</legend>
        <div className="flex flex-wrap gap-2">
          {DAYS.map((d, i) => {
            const on = days.includes(i);
            return (
              <button key={d} type="button" aria-pressed={on} onClick={() => setDays(on ? days.filter((x) => x !== i) : [...days, i])} className={cn("press min-h-11 min-w-11 rounded-full px-3 t-subhead font-medium", on ? "bg-champagne text-on-accent" : "bg-surface-2 hover:bg-surface-3")}>
                {d}
              </button>
            );
          })}
        </div>
      </fieldset>
      <div>
        <span className="t-subhead text-text-2">Tag them as</span>
        <Segmented label="Tag" value={tag} onChange={setTag} options={TAGS} />
      </div>
      <Btn
        onClick={(e) => {
          void preview((e.currentTarget as HTMLElement).closest("form"));
        }}
      >
        Preview matches
      </Btn>
      {prev && (
        <div className="t-subhead rounded-[12px] bg-surface-2 p-3" aria-live="polite">
          {typeof prev === "string" ? (
            <p className="text-bad">{prev}</p>
          ) : (
            <>
              <p>
                {prev.count} past {prev.count === 1 ? "drive matches" : "drives match"}; {prev.tagged} already {prev.tagged === 1 ? "has" : "have"} a tag and will stay as {prev.tagged === 1 ? "it is" : "they are"}.
              </p>
              <ul className="t-footnote mt-1 text-text-2">
                {prev.sample.map((s) => (
                  <li key={s}>{s}</li>
                ))}
              </ul>
            </>
          )}
        </div>
      )}
      {state && !state.ok && (
        <p role="alert" className="t-footnote text-bad">
          {state.message}
        </p>
      )}
      <div className="flex gap-2">
        <Btn className="flex-1" onClick={onDone}>
          Cancel
        </Btn>
        <Btn type="submit" variant="primary" className="flex-1" disabled={pending}>
          Save rule
        </Btn>
      </div>
    </form>
  );
}
