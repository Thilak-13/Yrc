import type { Metadata, Viewport } from "next";
import localFont from "next/font/local";
import { Toaster } from "@/components/ui/sonner";
import "./globals.css";
import { isLayoutPreview, isLocalDemo } from "@/lib/demo";

// Self-hosted (no font CDN): Plus Jakarta Sans, SIL OFL 1.1 — see src/fonts/OFL.txt
const jakarta = localFont({
  src: [
    { path: "../fonts/plus-jakarta-sans-latin-wght-normal.woff2", style: "normal", weight: "200 800" },
    { path: "../fonts/plus-jakarta-sans-latin-wght-italic.woff2", style: "italic", weight: "200 800" },
  ],
  variable: "--font-sans",
  display: "swap",
});

export const metadata: Metadata = {
  robots: process.env.NEXT_PUBLIC_BETA_MODE === "true" ? { index: false, follow: false } : undefined,
  title: {
    default: "YRC Hackathon 2027 | Youth Red Cross, Easwari Engineering College",
    template: "%s | YRC Hackathon 2027",
  },
  description:
    "YRC Hackathon 2027 — a 24-hour flagship hackathon hosted by the Youth Red Cross, Easwari Engineering College. 29–30 January 2027.",
  icons: { icon: "/yrc-logo.png", apple: "/icons/apple-touch-icon.png" },
  // Absolute URLs for the share image (WhatsApp, LinkedIn) need the public address.
  metadataBase: new URL(process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000"),
  openGraph: {
    title: "YRC Hackathon 2027",
    description: "A 24-hour hackathon by the Youth Red Cross, Easwari Engineering College · 29–30 January 2027",
    siteName: "YRC Hackathon 2027",
    type: "website",
  },
};

export const viewport: Viewport = { themeColor: "#6a0815", viewportFit: "cover" };

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en" className={jakarta.variable}>
      <body className="min-h-dvh antialiased">
        {process.env.NEXT_PUBLIC_BETA_MODE === "true" && (
          <div className="bg-amber-100 px-4 py-2 text-center text-sm font-semibold text-amber-950" role="note">
            {isLayoutPreview()
              ? "Layout preview · Sample event details. Registration and check-in are unavailable."
              : isLocalDemo()
                ? "Local demo · Fictional data and simulated payments. No money is collected."
                : "Beta testing · Use dummy participant details and Razorpay test payments only."}
          </div>
        )}
        {children}
        <Toaster richColors position="top-center" />
      </body>
    </html>
  );
}
