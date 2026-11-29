import { RoleGate } from "@/components/role-gate";
import { ADMIN_ROLES } from "@/lib/roles";

export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <RoleGate roles={ADMIN_ROLES} title="Admin">
      {children}
    </RoleGate>
  );
}
