import type { MetadataRoute } from "next";

/** Lets Android install the app ("Install app") so study reminders arrive like an app's. */
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Habit Tracker · Study Station",
    short_name: "Study Station",
    description: "BCS study plan, daily habits and reminders.",
    id: "/work-station",
    start_url: "/work-station",
    scope: "/",
    display: "standalone",
    background_color: "#f3f1ea",
    theme_color: "#1d6f50",
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png" },
      { src: "/icons/maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
