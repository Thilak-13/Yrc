import type { Metadata } from "next";
import localFont from "next/font/local";
import { Toaster } from "@/components/ui/sonner";
import "./globals.css";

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
  title: {
    default: "YRC Hackathon 2027 | Youth Red Cross, Easwari Engineering College",
    template: "%s | YRC Hackathon 2027",
  },
  description:
    "YRC Hackathon 2027 — a 24-hour flagship hackathon hosted by the Youth Red Cross, Easwari Engineering College. 29–30 January 2027.",
  icons: { icon: "/yrc-logo.png" },
  // Absolute URLs for the share image (WhatsApp, LinkedIn) need the public address.
  metadataBase: new URL(process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000"),
  openGraph: {
    title: "YRC Hackathon 2027",
    description: "A 24-hour hackathon by the Youth Red Cross, Easwari Engineering College · 29–30 January 2027",
    siteName: "YRC Hackathon 2027",
    type: "website",
  },
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en" className={jakarta.variable}>
      <body className="min-h-dvh antialiased">
        {children}
        <Toaster richColors position="top-center" />
      </body>
    </html>
  );
}
