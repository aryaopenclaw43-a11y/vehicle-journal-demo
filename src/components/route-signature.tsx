import type { RouteMark } from "@/lib/route-signature";

export function Signature({ mark }: { mark: RouteMark }) {
  return <svg className="size-16 shrink-0 rounded-lg bg-[#151e2c] p-1" viewBox="0 0 72 72" role="img" aria-label="Shape of the route, simplified from recorded positions">
    <polyline points={mark.points} fill="none" stroke={mark.color} strokeWidth="2.5" strokeLinejoin="round" />
  </svg>;
}
