import { RoleGate } from "@/components/role-gate";
import { JUDGE_ROLES } from "@/lib/roles";

export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <RoleGate roles={JUDGE_ROLES} title="Judging">
      {children}
    </RoleGate>
  );
}
