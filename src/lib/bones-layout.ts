/** Where a formula note goes next to its card in the "Show the bones" overlay (Work Order 8, A1 item 7). Viewport coordinates. */
export type Box = { left: number; top: number; right: number; bottom: number };
export type Placement = { x: number; y: number; side: "right" | "left" | "below" | "above" | "inside"; line: { x1: number; y1: number; x2: number; y2: number } | null };

const GAP = 16;
const MARGIN = 8;
const clamp = (v: number, lo: number, hi: number) => Math.min(Math.max(v, lo), Math.max(lo, hi));

export function placeNote(card: Box, note: { w: number; h: number }, view: { w: number; h: number }): Placement {
  const midY = (card.top + card.bottom) / 2;
  const y = clamp(card.top, MARGIN, view.h - note.h - MARGIN);
  if (card.right + GAP + note.w <= view.w - MARGIN) {
    return { x: card.right + GAP, y, side: "right", line: { x1: card.right, y1: clamp(midY, y + 12, y + note.h - 12), x2: card.right + GAP, y2: clamp(midY, y + 12, y + note.h - 12) } };
  }
  if (card.left - GAP - note.w >= MARGIN) {
    const ly = clamp(midY, y + 12, y + note.h - 12);
    return { x: card.left - GAP - note.w, y, side: "left", line: { x1: card.left, y1: ly, x2: card.left - GAP, y2: ly } };
  }
  const x = clamp(card.left, MARGIN, view.w - note.w - MARGIN);
  const lx = clamp((card.left + card.right) / 2, x + 12, x + note.w - 12);
  if (card.bottom + GAP + note.h <= view.h - MARGIN) {
    return { x, y: card.bottom + GAP, side: "below", line: { x1: lx, y1: card.bottom, x2: lx, y2: card.bottom + GAP } };
  }
  if (card.top - GAP - note.h >= MARGIN) {
    return { x, y: card.top - GAP - note.h, side: "above", line: { x1: lx, y1: card.top, x2: lx, y2: card.top - GAP } };
  }
  return { x, y: clamp(card.top + MARGIN, MARGIN, view.h - note.h - MARGIN), side: "inside", line: null };
}

/** True when any part of the box is on screen. */
export const onScreen = (b: Box, view: { w: number; h: number }) => b.bottom > 0 && b.top < view.h && b.right > 0 && b.left < view.w;

export type Placed = { key: string; x: number; y: number; w: number; h: number; line: Placement["line"] };

/**
 * Pushes notes that overlap one another down below the earlier one (their leader lines follow). A note that would then fall off the
 * bottom of the screen is left out; scroll to see it. Returns the notes to draw and how many were left out.
 */
export function avoidOverlap(notes: Placed[], view: { h: number }): { shown: Placed[]; hidden: number } {
  const shown: Placed[] = [];
  let hidden = 0;
  for (const note of [...notes].sort((a, b) => a.y - b.y || a.x - b.x)) {
    let y = note.y;
    for (let pass = 0; pass < shown.length + 1; pass++) {
      const hit = shown.find((p) => note.x < p.x + p.w && p.x < note.x + note.w && y < p.y + p.h && p.y < y + note.h);
      if (!hit) break;
      y = hit.y + hit.h + 8;
    }
    if (y + note.h > view.h - 8) {
      hidden++;
      continue;
    }
    const dy = y - note.y;
    shown.push({ ...note, y, line: note.line && dy ? { ...note.line, y2: note.line.y2 + dy } : note.line });
  }
  return { shown, hidden };
}
