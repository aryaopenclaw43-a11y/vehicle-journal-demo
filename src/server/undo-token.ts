import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";

const undoState = globalThis as typeof globalThis & { journalUndoKey?: Buffer };
const signingKey = undoState.journalUndoKey ?? randomBytes(32);
undoState.journalUndoKey = signingKey;

function signature(ids: string, receipt: boolean) {
  return createHmac("sha256", signingKey).update(receipt ? "receipt:" : "toast:").update(ids).digest();
}

export function sealUndo(ids: string[], receipt = false) {
  const payload = ids.join(".");
  return `${payload}~${signature(payload, receipt).toString("base64url")}`;
}

export function openUndo(token: string, receipt: boolean): string[] {
  if (typeof token !== "string" || token.length > 512) return [];
  const match = /^(\d{1,16}(?:\.\d{1,16}){0,19})~([\w-]{43})$/.exec(token);
  if (!match) return [];
  const [, payload, mac] = match;
  if (!timingSafeEqual(signature(payload, receipt), Buffer.from(mac, "base64url"))) return [];
  return payload.split(".");
}
