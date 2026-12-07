"use server";
import { revalidatePath } from "next/cache";
import { write, writeTx } from "@/server/db";
import { attachments, isPreviewPhoto } from "@/server/vault/attachments";
export async function saveHomeView(data: FormData) {
  const value = data.get("view");
  if (value !== "today" && value !== "map" && value !== "board" && value !== "cabin" && value !== "anatomy" && value !== "garage") return;
  await write(
    "insert into journal.settings(key,value) values ('home_start_page',to_jsonb($1::text)) on conflict(key) do update set value=excluded.value,updated_at=now()",
    [value],
  );
  revalidatePath("/");
  revalidatePath("/settings/home");
}

export async function saveHomeHero(data: FormData) {
  const value = data.get("hero");
  if (value !== "showroom" && value !== "compact") return;
  await write(
    "insert into journal.settings(key,value) values ('home_hero',to_jsonb($1::text)) on conflict(key) do update set value=excluded.value,updated_at=now()",
    [value],
  );
  revalidatePath("/");
  revalidatePath("/settings/home");
}

export async function saveHomeMotivation(enabled: boolean) {
  if (typeof enabled !== "boolean") return false;
  try {
    await write(`insert into journal.settings (key, value) values ('home_motivation', to_jsonb($1::boolean))
      on conflict (key) do update set value = excluded.value, updated_at = now()`, [enabled]);
    revalidatePath("/", "layout");
    return true;
  } catch (error) {
    console.error("[home motivation]", error);
    return false;
  }
}

export type ReasonState = { ok: boolean; message: string } | null;

export async function saveDriveReason(_: ReasonState, form: FormData): Promise<ReasonState> {
  const text = String(form.get("reason") ?? "").trim();
  const photo = String(form.get("photo") ?? "");
  if (text.length > 140 || /[\r\n]/.test(text)) return { ok: false, message: "Use one line up to 140 characters." };
  try {
    if (photo && !(await attachments()).some((row) => row.id === photo && isPreviewPhoto(row))) return { ok: false, message: "Choose an available photo from the vault." };
    await writeTx(async (q) => {
      await q(`insert into journal.settings (key, value) values ('why_i_drive', to_jsonb($1::text)), ('why_i_drive_photo', to_jsonb($2::text))
        on conflict (key) do update set value = excluded.value, updated_at = now() where settings.value is distinct from excluded.value`, [text, photo]);
    });
    revalidatePath("/", "layout");
    return { ok: true, message: "Saved." };
  } catch (error) {
    console.error("[why I drive]", error);
    return { ok: false, message: "Couldn’t save Why I drive." };
  }
}
