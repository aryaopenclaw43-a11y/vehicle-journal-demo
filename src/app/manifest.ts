import type { MetadataRoute } from "next";

// Lets the dashboard be added to a phone's home screen and open without browser bars.
// Icon shortcuts (work order 8, item 125): press and hold (phone) or right-click (desktop) the installed icon for these.
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Vehicle Journal Demo",
    short_name: "Model 3",
    description: "Standalone vehicle journal with fictional data.",
    start_url: "/",
    display: "standalone",
    display_override: ["window-controls-overlay"],
    background_color: "#0C0D0F",
    theme_color: "#0C0D0F",
    icons: [
      { src: "/pwa-icon/192", sizes: "192x192", type: "image/png" },
      { src: "/pwa-icon/512", sizes: "512x512", type: "image/png" },
      { src: "/pwa-icon/maskable", sizes: "512x512", type: "image/png", purpose: "maskable" },
      { src: "/icon.svg", sizes: "any", type: "image/svg+xml" },
    ],
    shortcuts: [
      { name: "Add earnings", url: "/money/entries?add=earnings" },
      { name: "Start shift", url: "/trips/shift" },
      { name: "What if?", url: "/money/playground" },
      { name: "Ledger", url: "/money/entries" },
    ],
  };
}
