"use client";

import { type ReactNode, useState } from "react";

import { Check, ChevronsUpDown, MoreHorizontal } from "lucide-react";
import { DropdownMenu } from "radix-ui";

import { useIsMobile } from "@/hooks/use-mobile";
import { cn } from "@/lib/cn";

import { Btn } from "./button";
import { Sheet } from "./sheet";

const PANEL =
  "material float-shadow z-50 min-w-[200px] max-h-[min(420px,var(--radix-dropdown-menu-content-available-height))] overflow-y-auto rounded-[14px] p-1 origin-(--radix-dropdown-menu-content-transform-origin) data-[state=open]:animate-in data-[state=open]:fade-in-0 data-[state=open]:zoom-in-92 data-[state=closed]:animate-out data-[state=closed]:fade-out-0";
const ITEM =
  "relative flex min-h-11 cursor-default select-none items-center gap-2 rounded-[10px] px-3 t-body outline-none data-[highlighted]:bg-surface-3 data-[disabled]:opacity-40";

/** Generic menu: pass a trigger and <MenuItem>s. Panel is material, radius 14, rows 44 px. */
export function Menu({
  trigger,
  children,
  align = "end",
}: {
  trigger: ReactNode;
  children: ReactNode;
  align?: "start" | "center" | "end";
}) {
  return (
    <DropdownMenu.Root>
      <DropdownMenu.Trigger asChild>{trigger}</DropdownMenu.Trigger>
      <DropdownMenu.Portal>
        <DropdownMenu.Content align={align} sideOffset={6} className={PANEL}>
          {children}
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
  );
}
export function MenuItem({ children, danger, ...p }: DropdownMenu.DropdownMenuItemProps & { danger?: boolean }) {
  return (
    <DropdownMenu.Item className={cn(ITEM, danger && "text-bad")} {...p}>
      {children}
    </DropdownMenu.Item>
  );
}
export function MenuLabel({ children }: { children: ReactNode }) {
  return <DropdownMenu.Label className="t-caption px-3 pt-2 pb-1 text-text-3">{children}</DropdownMenu.Label>;
}
export function MenuSeparator() {
  return <DropdownMenu.Separator className="my-1 h-px bg-separator" />;
}

export type Option = { value: string; label: string; group?: string };

function grouped(options: Option[]) {
  const out: { group?: string; items: Option[] }[] = [];
  for (const o of options) {
    const last = out[out.length - 1];
    if (last && last.group === o.group) last.items.push(o);
    else out.push({ group: o.group, items: [o] });
  }
  return out;
}

/**
 * Drop-down: a pill with the current value and an up-down chevron. Panel with a check beside the current choice,
 * optional section headings. On a phone, lists longer than 7 items open as a bottom sheet.
 * Submits under `name` through a hidden input, so it works inside a <form>.
 */
export function SelectMenu({
  value,
  onChange,
  options,
  label,
  name,
  align = "start",
  className,
}: {
  value: string;
  onChange: (v: string) => void;
  options: Option[];
  label: string;
  name?: string;
  align?: "start" | "center" | "end";
  className?: string;
}) {
  const [sheet, setSheet] = useState(false);
  const mobile = useIsMobile();
  const current = options.find((o) => o.value === value);
  const groups = grouped(options);
  const pill = (
    <button
      type="button"
      aria-label={`${label}: ${current?.label ?? "none"}`}
      onClick={mobile && options.length > 7 ? () => setSheet(true) : undefined}
      className={cn(
        "press inline-flex min-h-11 items-center justify-between gap-2 rounded-full bg-surface-2 pr-3 pl-4 t-subhead font-medium hover:bg-surface-3",
        className,
      )}
    >
      <span className="truncate">{current?.label ?? "Choose"}</span>
      <ChevronsUpDown className="size-4 shrink-0 text-text-2" strokeWidth={1.75} aria-hidden />
    </button>
  );
  const hidden = name ? <input type="hidden" name={name} value={value} /> : null;

  if (mobile && options.length > 7) {
    return (
      <>
        {hidden}
        {pill}
        <Sheet open={sheet} onOpenChange={setSheet} title={label}>
          {groups.map((g, gi) => (
            <div key={gi} className="mb-2">
              {g.group && <p className="t-caption px-1 pt-2 pb-1 text-text-3">{g.group}</p>}
              {g.items.map((o) => (
                <button
                  key={o.value}
                  type="button"
                  onClick={() => {
                    onChange(o.value);
                    setSheet(false);
                  }}
                  className="press flex min-h-11 w-full items-center justify-between rounded-[10px] px-2 text-left t-body hover:bg-surface-3"
                >
                  {o.label}
                  {o.value === value && <Check className="size-[18px] text-champagne" aria-hidden />}
                </button>
              ))}
            </div>
          ))}
        </Sheet>
      </>
    );
  }

  return (
    <>
      {hidden}
      <DropdownMenu.Root>
        <DropdownMenu.Trigger asChild>{pill}</DropdownMenu.Trigger>
        <DropdownMenu.Portal>
          <DropdownMenu.Content align={align} sideOffset={6} className={PANEL}>
            <DropdownMenu.RadioGroup value={value} onValueChange={onChange}>
              {groups.map((g, gi) => (
                <div key={gi}>
                  {gi > 0 && <MenuSeparator />}
                  {g.group && <MenuLabel>{g.group}</MenuLabel>}
                  {g.items.map((o) => (
                    <DropdownMenu.RadioItem key={o.value} value={o.value} className={cn(ITEM, "pr-9")}>
                      {o.label}
                      <DropdownMenu.ItemIndicator className="absolute right-3">
                        <Check className="size-[18px] text-champagne" aria-hidden />
                      </DropdownMenu.ItemIndicator>
                    </DropdownMenu.RadioItem>
                  ))}
                </div>
              ))}
            </DropdownMenu.RadioGroup>
          </DropdownMenu.Content>
        </DropdownMenu.Portal>
      </DropdownMenu.Root>
    </>
  );
}

/** "…" menu on list rows: Edit and Delete. Delete is rose and asks for confirmation first. */
export function RowMenu({
  label,
  onEdit,
  onDelete,
  deleteText = "You can undo this for a few seconds afterwards.",
}: {
  label: string;
  onEdit?: () => void;
  onDelete?: () => void;
  deleteText?: string;
}) {
  const [confirm, setConfirm] = useState(false);
  return (
    <>
      <Menu
        trigger={
          <button
            type="button"
            aria-label={`Actions for ${label}`}
            className="press grid size-11 shrink-0 place-items-center rounded-full text-text-2 hover:bg-surface-3"
          >
            <MoreHorizontal className="size-[22px]" strokeWidth={1.75} aria-hidden />
          </button>
        }
      >
        {onEdit && <MenuItem onSelect={onEdit}>Edit</MenuItem>}
        {onDelete && (
          <MenuItem danger onSelect={() => setConfirm(true)}>
            Delete
          </MenuItem>
        )}
      </Menu>
      <Sheet open={confirm} onOpenChange={setConfirm} title={`Delete ${label}?`}>
        <p className="t-body text-text-2">{deleteText}</p>
        <div className="mt-4 flex gap-2">
          <Btn className="flex-1" onClick={() => setConfirm(false)}>
            Cancel
          </Btn>
          <Btn
            variant="destructive"
            className="flex-1 bg-bad/14"
            onClick={() => {
              setConfirm(false);
              onDelete?.();
            }}
          >
            Delete
          </Btn>
        </div>
      </Sheet>
    </>
  );
}
