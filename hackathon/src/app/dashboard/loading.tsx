import { PageSkeleton } from "@/components/page-skeleton";

/** Segment-level fallback for dashboard navigations; each page also has its own <Suspense>. */
export default function DashboardLoading() {
  return <PageSkeleton />;
}
