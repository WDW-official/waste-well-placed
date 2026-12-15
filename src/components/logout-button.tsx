"use client";
import { useState } from "react";
import { toast } from "sonner";
import { LogOut } from "lucide-react";
import { clearDraft } from "@/lib/booking-client";
import { useRouter } from "next/navigation";
export function LogoutButton() {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  return (
    <button
      type="button"
      disabled={busy}
      className="btn btn-outline"
      onClick={async () => {
        setBusy(true);
        const response = await fetch("/api/auth/logout", {
          method: "POST",
        }).catch(() => null);
        if (!response?.ok) {
          toast.error("Could not log out. Please try again.");
          setBusy(false);
          return;
        }
        window.dispatchEvent(new Event("wwp-session-change"));
        clearDraft();
        router.push("/");
        router.refresh();
      }}
    >
      <LogOut size={17} aria-hidden />
      {busy ? "Logging out…" : "Log out"}
    </button>
  );
}
