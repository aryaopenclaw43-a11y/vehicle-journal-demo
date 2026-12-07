import { randomBytes, randomInt } from "node:crypto";
import { type NextRequest, NextResponse } from "next/server";
import { type PanelCommand, defaultZones, isCommandView } from "@/lib/command-centre";
import { validDay } from "@/lib/timeline";
import { today } from "@/server/journal-data";

type Session = {
  code: string;
  display: string;
  remote?: string;
  pairUntil: number;
  expires: number;
  changes: Partial<Record<number, PanelCommand>>;
  revision: number;
};

const sessions = new Map<string, Session>();
const minute = 60_000;
let pairAttempts: number[] = [];
const key = () => randomBytes(24).toString("base64url");
const send = (value: object, status = 200) => NextResponse.json(value, { status, headers: { "Cache-Control": "private, no-store" } });

export async function POST(req: NextRequest) {
  if (req.cookies.get("demo")?.value === "1") return send({ error: "Remote control is unavailable in Demo." }, 403);
  const raw = await req.text();
  if (raw.length > 1024) return send({ error: "Request too large." }, 413);
  let body: Record<string, unknown>;
  try {
    const value = JSON.parse(raw);
    if (!value || typeof value !== "object" || Array.isArray(value)) throw new Error();
    body = value;
  } catch {
    return send({ error: "Invalid request." }, 400);
  }
  const now = Date.now();
  for (const [id, session] of sessions) if (session.expires <= now) sessions.delete(id);
  if (body.action === "create") {
    if (sessions.size >= 12) return send({ error: "Too many displays are paired. Try again later." }, 429);
    const used = new Set(Array.from(sessions.values(), ({ code }) => code));
    let code: string;
    do { code = String(randomInt(10_000)).padStart(4, "0"); } while (used.has(code));
    const id = key();
    const session: Session = { code, display: key(), pairUntil: now + 2 * minute, expires: now + 2 * minute, revision: 0, changes: {} };
    sessions.set(id, session);
    return send({ id, code, token: session.display });
  }
  if (body.action === "pair") {
    if (typeof body.code !== "string" || !/^\d{4}$/.test(body.code)) return send({ error: "Enter the four-digit code on the TV." }, 400);
    pairAttempts = pairAttempts.filter((attempt) => now - attempt < minute);
    if (pairAttempts.length >= 8) return send({ error: "Too many attempts. Wait one minute and try again." }, 429);
    pairAttempts.push(now);
    for (const [id, session] of sessions) {
      if (session.code !== body.code || session.pairUntil <= now || session.remote) continue;
      session.remote = key();
      session.expires = now + 60 * minute;
      return send({ id, token: session.remote });
    }
    return send({ error: "That code is unavailable. Get a new one on the TV." }, 404);
  }
  const session = typeof body.id === "string" ? sessions.get(body.id) : undefined;
  if (!session || typeof body.token !== "string") return send({ error: "Pairing expired. Get a new code on the TV." }, 404);
  if (body.action === "close" && (body.token === session.display || body.token === session.remote)) {
    sessions.delete(body.id as string);
    return send({});
  }
  if (body.action === "read" && body.token === session.display) {
    return send({ paired: Boolean(session.remote), changes: session.changes });
  }
  if ((body.action === "change" || body.action === "replay") && body.token === session.remote) {
    if (typeof body.zone !== "number" || !Number.isInteger(body.zone) || body.zone < 0 || body.zone >= defaultZones.length) {
      return send({ error: "Choose a panel and a Journal view." }, 400);
    }
    if (body.action === "change") {
      if (!isCommandView(body.view)) return send({ error: "Choose a Journal view." }, 400);
      session.changes[body.zone] = { revision: ++session.revision, view: body.view };
    } else {
      const { day, seconds, playing } = body;
      if (typeof day !== "string" || !validDay(day) || day > today() ||
          typeof seconds !== "number" || !Number.isInteger(seconds) || seconds < 0 || seconds >= 86_400 ||
          typeof playing !== "boolean") {
        return send({ error: "Choose a recorded day and time." }, 400);
      }
      const previous = session.changes[body.zone]?.replay;
      const revision = ++session.revision;
      const seekId = previous && previous.day === day && previous.seconds === seconds && body.seek !== true
        ? previous.seekId : key();
      session.changes[body.zone] = { revision, view: "map", replay: { day, seconds, playing, seekId } };
    }
    return send({});
  }
  return send({ error: "Pairing expired. Get a new code on the TV." }, 403);
}
