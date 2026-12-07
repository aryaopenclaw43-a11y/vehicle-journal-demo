import Link from "next/link";

import { Btn } from "@/components/kit";

/** Lost on the prairie (work order 8, item 150): the line car alone on an empty prairie road under a wide sky. A still drawing; no motion. */
export default function NotFound() {
  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col items-center justify-center gap-4 px-4 text-center">
      <svg viewBox="0 0 320 160" className="w-full max-w-sm text-text-2" role="img" aria-label="A small car alone on a long empty prairie road under a wide sky">
        <line x1="0" y1="92" x2="320" y2="92" stroke="currentColor" strokeOpacity="0.45" />
        <path d="M150 92 L170 92 L260 160 L60 160 Z" fill="currentColor" fillOpacity="0.12" />
        <path d="M160 92 L160 160" stroke="currentColor" strokeOpacity="0.5" strokeDasharray="6 8" />
        <path d="M10 70 q30 -12 60 0 t60 0" fill="none" stroke="currentColor" strokeOpacity="0.2" />
        <path d="M200 52 q22 -8 46 0 t46 0" fill="none" stroke="currentColor" strokeOpacity="0.2" />
        <g transform="translate(138 118)" fill="none" stroke="var(--champagne, #d9bf8c)" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
          <path d="M2 18 Q2 10 9 8 L16 3 Q22 0 30 0 Q38 0 42 4 L46 8 Q50 10 50 18 Z" />
          <circle cx="13" cy="19" r="4" />
          <circle cx="39" cy="19" r="4" />
        </g>
      </svg>
      <h1 className="t-title-1">This road doesn&apos;t go anywhere</h1>
      <p className="t-subhead text-text-2">That drive, charging session or page is not here. It may have been removed, or the link has a typo.</p>
      <Btn variant="primary" asChild>
        <Link href="/">Back to Home</Link>
      </Btn>
    </main>
  );
}
