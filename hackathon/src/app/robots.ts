import type { MetadataRoute } from "next";

export default function robots(): MetadataRoute.Robots {
  return {
    rules: process.env.NEXT_PUBLIC_BETA_MODE === "true"
      ? { userAgent: "*", disallow: "/" }
      : { userAgent: "*", allow: "/", disallow: ["/api/", "/admin", "/dashboard", "/scanner", "/judge", "/login", "/onboarding", "/join/"] },
  };
}
