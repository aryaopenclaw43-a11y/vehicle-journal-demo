"use server";

import { revalidatePath } from "next/cache";
import { rebuildVault } from "@/server/vault/export";
import { saveOwner } from "@/server/vault/files";
import { invalidateVaultSearch, searchVault } from "@/server/vault/search";

export async function rebuildMind() {
  try {
    await rebuildVault();
    revalidatePath("/mind");
    revalidatePath("/settings/digital-mind");
    return "Vault rebuilt.";
  } catch {
    return "Could not rebuild the vault. Check the folder and try again.";
  }
}

export async function saveMind(id: string, text: string) {
  try {
    await saveOwner(id, text);
    invalidateVaultSearch();
    revalidatePath("/mind");
    return "Saved.";
  } catch {
    return "Could not save this note.";
  }
}

export async function findMind(query: string) {
  return searchVault(typeof query === "string" ? query : "", 8).catch(() => []);
}
