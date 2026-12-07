import { type NextRequest, NextResponse } from "next/server";

import { PRESENTATION_COOKIE, PRESENTATION_NO_STORE, PRESENTATION_PATH, presentationHtml } from "@/lib/server-presentation";
import { getGlance } from "@/server/car-glance";

export const dynamic = "force-dynamic";

const responseHeaders = {
  ...PRESENTATION_NO_STORE,
  "Content-Security-Policy": "default-src 'none'; style-src 'unsafe-inline'; form-action 'self'; base-uri 'none'; frame-ancestors 'self'",
  "Referrer-Policy": "no-referrer",
};

export async function GET(req: NextRequest) {
  if (req.headers.has("rsc")) return new Response(null, { status: 403, headers: responseHeaders });
  const active = req.cookies.get(PRESENTATION_COOKIE)?.value === "1";
  const reading = active ? await getGlance().catch(() => null) : null;
  return new Response(presentationHtml(reading, active), { headers: {
    ...responseHeaders, "Content-Type": "text/html; charset=utf-8",
  } });
}

export async function POST(req: NextRequest) {
  // Proxy also applies the normal same-origin write gate. Forms here have no JSON or RSC action.
  if (req.headers.has("next-action") || !req.headers.get("content-type")?.startsWith("application/x-www-form-urlencoded"))
    return new Response(null, { status: 415, headers: responseHeaders });
  if ((Number(req.headers.get("content-length")) || 0) > 64) return new Response(null, { status: 413, headers: responseHeaders });
  const mode = (await req.formData().catch(() => null))?.get("mode");
  if (mode !== "on" && mode !== "off") return new Response(null, { status: 400, headers: responseHeaders });
  const res = new NextResponse(null, {
    status: 303,
    headers: { ...responseHeaders, Location: mode === "on" ? PRESENTATION_PATH : "/", "Clear-Site-Data": '"cache"' },
  });
  res.cookies.set(PRESENTATION_COOKIE, mode === "on" ? "1" : "", {
    path: "/", httpOnly: true, sameSite: "strict", secure: req.nextUrl.protocol === "https:",
    ...(mode === "off" && { maxAge: 0 }),
  });
  return res;
}
