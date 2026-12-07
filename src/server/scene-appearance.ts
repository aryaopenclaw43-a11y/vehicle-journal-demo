// biome-ignore lint/correctness/noUndeclaredDependencies: Next resolves this guard as a built-in alias.
import "server-only";

import { statSync } from "node:fs";
import { join } from "node:path";
import { cache } from "react";

import { num } from "@/lib/car";
import { photoScenes, pickScene, type SceneConditions, type SceneOption, skyFor } from "@/lib/scenes";
import { isNight } from "@/lib/sun";

import { getDailyForecast, getPlace } from "./home";
import { TZ } from "./journal-data";
import { snapshot } from "./live";
import { weatherNow } from "./weather";

const availableScenes = cache(() => photoScenes.filter(({ still, portrait }) => {
  const files = [still.small, still.large];
  if (portrait) files.push(portrait.small, portrait.large);
  return files.every((file) => statSync(join(process.cwd(), "public", file), { throwIfNoEntry: false })?.isFile());
}));

export const sceneOptions = cache((): SceneOption[] => [
  { id: "auto", label: "Auto" },
  { id: "minimal", label: "Minimal" },
  ...availableScenes().map(({ id, label, still, focus }) => ({ id, label, preview: still.small, focus })),
]);

export const scenePreference = cache((value: string | undefined) => {
  if (value === undefined) return "auto";
  return sceneOptions().some(({ id }) => id === value) ? value : "minimal";
});

const localClock = new Intl.DateTimeFormat("en-CA", {
  timeZone: TZ, month: "numeric", day: "numeric", hour: "numeric", hourCycle: "h23",
});

async function forecastCode() {
  try {
    return (await getDailyForecast()).code;
  } catch {
    return null;
  }
}

async function liveConditions(): Promise<Omit<SceneConditions, "code">> {
  const { connected, values } = snapshot();
  const state = connected ? values.state?.value : undefined;
  const pluggedIn = connected && values.plugged_in?.value === "true";
  const at = new Date();
  const parts = localClock.formatToParts(at);
  const value = (key: "month" | "day" | "hour") => Number(parts.find(({ type }) => type === key)?.value);
  const [outside, place] = await Promise.all([
    num(values.outside_temp?.value) ?? weatherNow().then(({ temp }) => temp).catch(() => null),
    state === "charging" && pluggedIn
      ? getPlace({ lat: num(values.latitude?.value) ?? undefined, lon: num(values.longitude?.value) ?? undefined }).catch(() => null)
      : null,
  ]);
  return {
    state, pluggedIn, atHome: place?.name === "Home", outside,
    daylight: !isNight(at), hour: value("hour"), month: value("month"), day: value("day"),
  };
}

export const getSceneAppearance = cache(async (value: string | undefined) => {
  const choice = scenePreference(value);
  const scenes = availableScenes();
  const [code, observed] = await Promise.all([
    forecastCode(),
    choice === "auto" ? liveConditions() : undefined,
  ]);
  const automatic = observed
    ? pickScene({ ...observed, code }, new Set(scenes.map(({ id }) => id)))
    : undefined;
  const still = scenes.find(({ id }) => id === (automatic?.id ?? choice));
  const weather = skyFor(code);
  const weatherVideo = still?.weatherVideo;
  const matchingWeather = weatherVideo?.sky === weather ? weatherVideo.src : undefined;
  const candidates = still?.fallbackVideo
    ? [still.video, matchingWeather, still.fallbackVideo]
    : [matchingWeather, still?.video];
  const video = candidates.find((file) => file && statSync(join(process.cwd(), "public", file), { throwIfNoEntry: false })?.isFile());
  const scene = still && { ...still, video };
  return { choice, scene, reason: automatic?.reason, code };
});
