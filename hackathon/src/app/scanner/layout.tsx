import { RoleGate } from "@/components/role-gate";
import { SCANNER_ROLES } from "@/lib/roles";

export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <RoleGate roles={SCANNER_ROLES} title="Volunteer scanner">
      {children}
    </RoleGate>
  );
}
