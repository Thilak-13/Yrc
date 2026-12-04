import { Suspense } from "react";
import { Finale } from "@/components/finale";
import { finaleCandidates } from "./actions";

export const metadata = { title: "Run the finale" };
async function Controls() { return <Finale candidates={(await finaleCandidates()).map((team) => team.code)} />; }
export default function Page() { return <Suspense fallback={<p>Loading finalists…</p>}><Controls /></Suspense>; }
