export const PRESENTATION_PATH = "/presentation";
export const PRESENTATION_COOKIE = "journal-server-privacy";
export const PRESENTATION_NO_STORE = {
  "Cache-Control": "private, no-store, max-age=0",
  "X-Journal-Privacy": "redacted",
};

/** No Journal pages, flight responses, static images, exports or event streams are allowed through. */
export function presentationPolicy(path: string, method: string, headers: Headers, enabled: boolean) {
  if (path === PRESENTATION_PATH) return headers.has("rsc") ? "deny" : "allow";
  if (!enabled) return "allow";
  if (path === "/api/health" && (method === "GET" || method === "HEAD")) return "health";
  if ((method === "GET" || method === "HEAD") && !headers.has("rsc") &&
    (headers.get("sec-fetch-dest") === "document" || (!headers.has("sec-fetch-dest") && headers.get("accept")?.includes("text/html")))) return "redirect";
  return "deny";
}

type Reading = { batteryPercent?: unknown; rangeKm?: unknown };
const numeric = (value: unknown, suffix: string, max = Infinity) =>
  typeof value === "number" && Number.isFinite(value) && value >= 0 && value <= max ? `${Math.round(value)}${suffix}` : "Unavailable";

/** Only these two validated readings can reach the document. No dashboard payload is embedded. */
export function presentationHtml(reading: Reading | null, active: boolean) {
  const battery = numeric(reading?.batteryPercent, "%", 100);
  const range = numeric(reading?.rangeKm, " km");
  return `<!doctype html>
<html lang="en-CA"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="robots" content="noindex,nofollow"><title>Private presentation · Journal</title>
<style>
:root{color-scheme:light dark;font:100% system-ui,sans-serif}
body{margin:0;padding:clamp(1.25rem,6vw,4rem);min-height:85vh;display:grid;place-items:center}
main{width:min(100%,38rem)}h1{font-size:clamp(2rem,7vw,3.5rem);letter-spacing:-.04em;line-height:1.1;margin:0}
p{line-height:1.55}dl{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:1rem;margin:1.8rem 0}
dl div{padding:1rem;border:1px solid GrayText;border-radius:1rem}dd{margin:.4rem 0 0;font-size:clamp(1.1rem,5vw,1.8rem);font-weight:600}
button,a{box-sizing:border-box;min-height:44px;color:inherit}a{display:inline-flex;align-items:center}
button{font:inherit;padding:.65rem 1rem;border:1px solid GrayText;border-radius:2rem;background:Canvas;color:CanvasText;cursor:pointer}
:focus-visible{outline:3px solid Highlight;outline-offset:4px}
</style></head><body><main><h1>Private presentation</h1>
<p>${active ? "On in this browser." : "Preview. Turn it on before sharing this screen."} Only battery and range are shown here. The server withholds the rest of the Journal from requests in this mode.</p>
<dl><div><dt>Battery</dt><dd>${battery}</dd></div><div><dt>Rated range</dt><dd>${range}</dd></div></dl>
<p>This is a presentation setting. It does not sign you in or hide previously opened tabs.</p>
<form method="post" action="${PRESENTATION_PATH}">
<button name="mode" value="${active ? "off" : "on"}">${active ? "Turn off and return to Journal" : "Turn on private presentation"}</button>
</form>
${active ? "" : '<p><a href="/">Return to Journal</a></p>'}
</main></body></html>`;
}
