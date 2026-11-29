import { AdminSkeleton } from "@/components/page-skeleton";

/** Segment-level fallback for admin navigations (including filter/search changes). */
export default function AdminLoading() {
  return <AdminSkeleton />;
}
