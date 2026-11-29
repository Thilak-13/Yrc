import type { MetadataRoute } from "next";

/** Lets volunteers "Add to Home Screen" and open the scanner full-screen like an app. */
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "YRC Hackathon Scanner",
    short_name: "YRC Scanner",
    description: "Gate check-in and meal redemption for YRC Hackathon 2027 volunteers.",
    start_url: "/scanner",
    scope: "/",
    display: "standalone",
    orientation: "portrait",
    theme_color: "#6a0815",
    background_color: "#1a0104",
    icons: [{ src: "/yrc-logo.png", sizes: "any", type: "image/png", purpose: "any" }],
  };
}
