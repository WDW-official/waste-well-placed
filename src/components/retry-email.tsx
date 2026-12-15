"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { api } from "@/lib/operations/client";

export function RetryEmail({ id }: { id: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  return (
    <div>
      <button
        type="button"
        className="underline font-semibold"
        disabled={busy}
        onClick={async () => {
          setBusy(true);
          setMessage("");
          try {
            const result = await api<{ accepted: number }>(
              "/api/operations/email",
              { id },
            );
            if (!result.accepted)
              setMessage("Not accepted. Check sender settings.");
          } catch (error) {
            setMessage(
              error instanceof Error ? error.message : "Retry failed.",
            );
          } finally {
            setBusy(false);
            router.refresh();
          }
        }}
      >
        {busy ? "Sending…" : "Retry now"}
      </button>
      {message && (
        <p role="alert" className="field-error">
          {message}
        </p>
      )}
    </div>
  );
}
