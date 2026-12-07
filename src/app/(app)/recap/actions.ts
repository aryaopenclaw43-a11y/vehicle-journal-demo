"use server";

import { getMonthRecap } from "@/server/recap";
import { upsertNote, vaultWrite } from "@/server/vault/files";

/** Saves the recap as a note in the Digital mind. The note is plain text figures; nothing leaves this PC. */
export async function saveRecapNote(month: string): Promise<{ ok: boolean; message: string }> {
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(month)) return { ok: false, message: "Unknown month." };
  try {
    const r = await getMonthRecap(month);
    const lines = [
      `Distance (km):: ${Math.round(r.km)}`,
      `Drives:: ${r.drives}`,
      `Nights charged at home:: ${r.homeNights}`,
      `Uber earned (CAD):: ${Math.round(r.uber)}`,
      `Gas saved (CAD):: ${Math.round(r.gasSaved)}`,
      r.best ? `Best efficiency day:: ${r.best.day}, ${Math.round(r.best.whKm)} Wh/km` : "",
      r.worst ? `Hardest efficiency day:: ${r.worst.day}, ${Math.round(r.worst.whKm)} Wh/km` : "",
      r.coldest ? `Coldest drive:: ${r.coldest.day}, ${Math.round(r.coldest.temp)} °C` : "",
      r.longest ? `Longest trip:: ${r.longest.day}, ${r.longest.km.toFixed(1)} km` : "",
    ].filter(Boolean);
    await vaultWrite(() => upsertNote({ id: `Notes/Recap ${month}`, kind: "note", title: `${r.label} recap`, date: `${month}-01`, body: lines.join("\n\n") }));
    return { ok: true, message: "Saved to Digital mind" };
  } catch (e) {
    console.error("[recap note]", e);
    return { ok: false, message: "Couldn't save the note." };
  }
}
