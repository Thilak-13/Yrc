import type { MetadataRoute } from "next";

/** Lets volunteers "Add to Home Screen" and open the scanner full-screen like an app. */
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "YRC Hackathon Scanner",
    short_name: "YRC Scanner",
    description: "Gate check-in and meal redemption for YRC Hackathon 2027 volunteers.",
    start_url: "/scanner",
    id: "/scanner",
    scope: "/scanner",
    display: "standalone",
    orientation: "portrait",
    theme_color: "#6a0815",
    background_color: "#1a0104",
    icons: [
      { src: "/icons/scanner-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icons/scanner-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/icons/scanner-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
