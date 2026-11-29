import { RoleGate } from "@/components/role-gate";
import { ALL_ROLES } from "@/lib/roles";

export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <RoleGate roles={ALL_ROLES} title="Your dashboard">
      {children}
    </RoleGate>
  );
}
