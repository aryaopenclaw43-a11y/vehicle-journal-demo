"use server";

import { revalidatePath } from "next/cache";
import { cookies } from "next/headers";

import { scenePreference } from "@/server/scene-appearance";

const YEAR = 60 * 60 * 24 * 365;
const VALUES = {
  theme: ["system", "light", "dark", "night", "sunset"],
  units: ["psi", "bar"],
  accent: ["champagne", "mist", "sage", "car"],
  text: ["normal", "large"],
  "scene-phone-motion": ["on", "off"],
  "scene-accent": ["on", "off"],
};

/** Appearance and units are per-browser preferences kept in cookies, so the server renders them with no flash. */
export async function setPreference(name: keyof typeof VALUES | "scene", value: string) {
  const valid = name === "scene"
    ? scenePreference(value) === value
    : Object.hasOwn(VALUES, name) && VALUES[name].includes(value);
  if (!valid) return false;
  (await cookies()).set(name, value, { path: "/", maxAge: YEAR, sameSite: "lax" });
  revalidatePath("/", "layout");
  return true;
}
