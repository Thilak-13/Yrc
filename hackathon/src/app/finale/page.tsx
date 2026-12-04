import Link from "next/link";
import { Finale } from "@/components/finale";
import { SiteHeader } from "@/components/site-header";

export const metadata = { title: "Live finale" };
export default function FinalePage() {
  return <><SiteHeader /><main id="main" className="mx-auto grid max-w-5xl gap-6 px-4 py-10"><h1 className="text-3xl font-extrabold">Live finale</h1><p>YRC Hackathon 2027 · Pitch order and stage timer</p><Finale /><Link href="/winners" className="font-semibold underline">View published results</Link></main></>;
}
