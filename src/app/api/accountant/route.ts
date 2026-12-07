import { accountantPack } from "@/server/accountant-pack";

export const dynamic = "force-dynamic";
let buildingPack = false;

/** GET /api/accountant?year=2026: a ZIP of records for one tax year, built here on the PC. A record for an accountant, not tax advice. */
export async function GET(req: Request) {
  const y = Number(new URL(req.url).searchParams.get("year") ?? new Date().getFullYear());
  if (!Number.isInteger(y) || y < 2020 || y > 2100) return new Response("Year must look like 2026", { status: 400 });
  if (buildingPack) return new Response("A pack is already being made. Try again shortly.", {
    status: 429,
    headers: { "Cache-Control": "no-store", "Retry-After": "5" },
  });
  buildingPack = true;
  try {
    const { bytes, filename } = await accountantPack(y);
    return new Response(new Uint8Array(bytes), { headers: { "Content-Type": "application/zip", "Content-Disposition": `attachment; filename="${filename}"`, "Cache-Control": "no-store" } });
  } catch {
    console.error("[accountant] Pack generation failed");
    return new Response("Couldn't make the pack.", { status: 500, headers: { "Cache-Control": "no-store" } });
  } finally {
    buildingPack = false;
  }
}
