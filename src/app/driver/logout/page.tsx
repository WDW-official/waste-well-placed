import { PlatformShell } from "@/components/platform-shell";
import { LogoutButton } from "@/components/logout-button";
export default function DriverLogout() {
  return (
    <PlatformShell
      back={{ href: "/driver", label: "Workspace" }}
      title="Sign out"
    >
      <LogoutButton />
    </PlatformShell>
  );
}
