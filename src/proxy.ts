import { type NextRequest, NextResponse } from "next/server";

import { allowsWriteOrigin } from "@/lib/request-origin";
import { PRESENTATION_COOKIE, PRESENTATION_NO_STORE, PRESENTATION_PATH, presentationPolicy } from "@/lib/server-presentation";
import { rowExists } from "@/server/exists";

// Limit access to this loopback-only demo and the container's health probe.
const DEFAULT_HOSTS = ["journal-demo.localhost:3180"];
const INTERNAL_HOSTS = ["127.0.0.1:3000", "localhost:3000"];
const allowed = new Set([...DEFAULT_HOSTS, ...INTERNAL_HOSTS]);
const LOCAL_HOSTS = allowed;

const refuse = (why: string) =>
  new NextResponse(`Refused: ${why}.`, { status: 421, headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store" } });

export async function proxy(req: NextRequest) {
  const host = (req.headers.get("host") ?? "").toLowerCase();
  if (!allowed.has(host)) return refuse("this address is not one of the dashboard's own names");

  // Anything that changes data must come from one of our own pages.
  if (req.method !== "GET" && req.method !== "HEAD" && !allowsWriteOrigin(req.headers, host, (LOCAL_HOSTS.has(host) || /^(127\.0\.0\.1|localhost):[0-9]+$/.test(host)))) {
    return refuse("this write needs the dashboard's own origin");
  }

  // Decide before checking database-backed paths, even for prefetches and file requests.
  const presentation = presentationPolicy(req.nextUrl.pathname, req.method, req.headers, req.cookies.get(PRESENTATION_COOKIE)?.value === "1");
  if (presentation === "health") return NextResponse.json({ redacted: true }, { status: 403, headers: PRESENTATION_NO_STORE });
  if (presentation === "redirect") return NextResponse.redirect(new URL(PRESENTATION_PATH, req.url), { status: 303, headers: PRESENTATION_NO_STORE });
  if (presentation === "deny") return new NextResponse(null, { status: 403, headers: PRESENTATION_NO_STORE });

  // Demo's document and export surfaces contain owner records even on a direct download.
  const privateExport = /^\/api\/(?:accountant|bill|binder|documents|logbook|mind\/files|photos|print|report|yearbook)(?:\/|$)/;
  if (req.cookies.get("demo")?.value === "1" && privateExport.test(req.nextUrl.pathname)) {
    return new NextResponse("This export is unavailable while presentation Demo mode is active.", {
      status: 403, headers: { "Cache-Control": "private, no-store", "Vary": "Cookie" },
    });
  }

  // Answer a real 404 for ids and months that do not exist, before the page starts streaming a 200.
  if (req.method === "GET" || req.method === "HEAD") {
    const url = req.nextUrl;
    const missing = () => NextResponse.rewrite(new URL("/__missing", req.url), { status: 404 });
    const m = /^\/(drives|charging)\/(\d+)\/?$/.exec(url.pathname);
    if (m) {
      const id = Number(m[2]);
      if (!Number.isSafeInteger(id) || id <= 0 || !(await rowExists(m[1] === "drives" ? "drive" : "charge", id))) return missing();
    } else if (url.pathname === "/money/report") {
      const mo = url.searchParams.get("month");
      if (mo != null && !/^\d{4}-(0[1-9]|1[0-2])$/.test(mo)) return missing();
    }
  }
  return NextResponse.next();
}

export const config = {
  // Everything, including the API and static files.
  matcher: "/:path*",
};
