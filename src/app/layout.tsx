import type { CSSProperties, ReactNode } from "react";

import { cookies } from "next/headers";

import type { Metadata, Viewport } from "next";

import { ACCENT_PAIRS, carAccent, isAccent } from "@/lib/accent";
import { read } from "@/server/db";
import { AutoNight } from "@/components/motion/auto-night";
import { HideAmounts } from "@/components/motion/hide-amounts";
import { Welcome } from "@/components/motion/welcome";
import { isNight } from "@/lib/sun";
import { privacyStartupScript } from "@/lib/privacy-startup";
import { getSceneAppearance } from "@/server/scene-appearance";
import { Toaster } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";

import { APP_WORLDS, DEFAULT_WORLD, journalTheme } from "@/lib/journal-themes";
import "./globals.css";
import "./journal-themes.css";
import "./privacy-startup.css";


export const metadata: Metadata = {
  title: { default: "Vehicle Journal Demo", template: "%s · Vehicle Journal Demo" },
  description: "A standalone vehicle journal with fictional demo data.",
  robots: { index: false, follow: false },
};

export const viewport: Viewport = {
  themeColor: "#0C0D0F",
  viewportFit: "cover",
};

export default async function RootLayout({ children }: Readonly<{ children: ReactNode }>) {
  // Appearance is a cookie so the server renders the right theme with no flash. Dark is the default.
  // "system" (set from Settings in Phase 6) leaves data-theme off so the device decides.
  const jar = await cookies();
  const pref = jar.get("theme")?.value;
  const world = jar.get("journal-world")?.value ?? DEFAULT_WORLD;
  const skin = journalTheme(world);
  const auto = pref === "sunset";
  const theme = pref === "light" || pref === "dark" || pref === "night" ? pref : auto ? (isNight(new Date()) ? "night" : "dark") : pref === "system" ? undefined : skin?.mode ?? "dark";
  const { scene } = await getSceneAppearance(jar.get("scene")?.value);
  const matchScene = jar.get("scene-accent")?.value === "on";
  // L1: the welcome moment, until the first page of this session has loaded.
  const welcome = !jar.get("welcomed");
  const raw = jar.get("accent")?.value;
  const accent = isAccent(raw) ? raw : "champagne";
  const large = jar.get("text")?.value === "large";
  let pair = accent === "car" ? ACCENT_PAIRS.champagne : ACCENT_PAIRS[accent];
  if (accent === "car") {
    try {
      const [c] = await read<{ color: string | null }>("select exterior_color as color from cars limit 1");
      pair = carAccent(c?.color);
    } catch {
      // Use the default accent while saved car details are unavailable.
    }
  }
  const style = {
    ...(accent !== "champagne" && { "--ac-d": pair.dark, "--ac-l": pair.light }),
    ...(scene && { "--scene-key": scene.key, "--scene-scrim": scene.scrim }),
  } as CSSProperties;
  return (
    <html
      lang="en-CA"
      data-theme={theme}
      data-world={skin?.id ?? APP_WORLDS.find(({ id }) => id === world)?.id}
      data-journal-skin={skin ? "" : undefined}
      data-welcome={welcome ? "1" : undefined}
      data-accent={accent === "champagne" ? undefined : accent}
      data-scene={scene?.id ?? "minimal"}
      data-match-scene={scene && matchScene ? "" : undefined}
      data-text={large ? "large" : undefined}
      style={style}
      suppressHydrationWarning
    >
      <head>
        {/* biome-ignore lint/security/noDangerouslySetInnerHtml: fixed local script with no user input, before private text can paint */}
        <script dangerouslySetInnerHTML={{ __html: privacyStartupScript }} />
      </head>
      <body className={`min-h-screen antialiased`}>
        <TooltipProvider>
          <HideAmounts />
          {children}
          {auto && <AutoNight />}
          <Welcome />
          <Toaster />
        </TooltipProvider>
      </body>
    </html>
  );
}
