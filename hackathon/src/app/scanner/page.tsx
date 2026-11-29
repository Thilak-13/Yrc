import type { Metadata } from "next";
import { ScannerApp } from "@/components/scanner/scanner-app";

export const metadata: Metadata = { title: "Volunteer scanner" };

// Access is enforced by the /scanner layout (VOLUNTEER and ADMIN only) and again by the server actions.
export default function ScannerPage() {
  return <ScannerApp />;
}
