"use client";

import { readSoundSettings, type SoundEvent } from "./sound-settings";

const SOUND_KEY = "sound-on";

export function soundEnabled(): boolean {
  try {
    return localStorage.getItem(SOUND_KEY) === "1";
  } catch {
    return false;
  }
}

let ctx: AudioContext | null = null;

const NOTES = {
  tick: [[1100, 0, 0.04]],
  tab: [[660, 0, 0.05], [880, 0.05, 0.05]],
  done: [[523, 0, 0.12], [659, 0.12, 0.12], [784, 0.24, 0.2]],
  alert: [[330, 0, 0.1], [330, 0.16, 0.1]],
  flip: [[1100, 0, 0.04]],
} as const;

function playSound(kind: SoundEvent, volume: number) {
  if (volume <= 0) return false;
  try {
    const Audio = window.AudioContext ?? (window as Window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Audio) return false;
    ctx ??= new Audio();
    if (ctx.state === "suspended") void ctx.resume().catch(() => undefined);
    const now = ctx.currentTime;
    const peak = Math.max(0.0001, volume * 0.0005);
    for (const [frequency, delay, duration] of NOTES[kind]) {
      const start = now + delay;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.frequency.setValueAtTime(frequency, start);
      gain.gain.setValueAtTime(0.0001, start);
      gain.gain.exponentialRampToValueAtTime(peak, start + 0.005);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);
      osc.connect(gain).connect(ctx.destination);
      osc.start(start);
      osc.stop(start + duration + 0.01);
    }
    return true;
  } catch {
    return false;
  }
}

export function previewSound(kind: SoundEvent, volume: number) {
  return playSound(kind, volume);
}

export function tone(kind: SoundEvent) {
  if (!soundEnabled()) return;
  const { volume, muted } = readSoundSettings();
  if (!muted.includes(kind)) playSound(kind, volume);
}

export function tick() { tone("tick"); }

/** A light tap on the phone, plus the optional tick. */
export function feedback() {
  try {
    navigator.vibrate?.(8);
  } catch {
    /* not supported */
  }
  tick();
}

/** Speaks a sentence with the device's own voice. It runs on the device and nothing is sent anywhere. Returns false when there is no voice. */
export function speak(text: string): boolean {
  if (typeof window === "undefined" || !("speechSynthesis" in window)) return false;
  window.speechSynthesis.cancel();
  const u = new SpeechSynthesisUtterance(text);
  u.lang = "en-CA";
  window.speechSynthesis.speak(u);
  return true;
}
