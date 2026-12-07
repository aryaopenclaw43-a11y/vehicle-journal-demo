import { cookies } from "next/headers";
import { figureById } from "@/server/figures/registry";

const options = { headers: { "Cache-Control": "private, no-store" } };

/** The formula and inputs of registered figures, for the "Show the bones" overlay. Demo gets nothing. */
export async function GET(request: Request) {
  if ((await cookies()).get("demo")?.value === "1") return Response.json(null, options);
  const ids = (new URL(request.url).searchParams.get("ids") ?? "").split(",").filter(Boolean).slice(0, 40);
  const rows = await Promise.all(ids.map(async (id) => {
    const figure = figureById(id);
    if (!figure) return null;
    try {
      const { simple, formula, inputs } = await figure.explain();
      return { id, label: figure.label, unit: figure.unit, simple, formula, inputs };
    } catch {
      return null;
    }
  }));
  return Response.json(rows.filter((row) => row != null), options);
}
