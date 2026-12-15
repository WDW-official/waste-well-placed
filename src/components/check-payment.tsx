"use client";
import { useState } from "react";
import { toast } from "sonner";
import { api } from "@/lib/operations/client";

export function CheckPayment({
  bookingId,
  onChecked,
}: {
  bookingId: string;
  onChecked: () => void;
}) {
  const [checking, setChecking] = useState(false);
  async function check() {
    setChecking(true);
    try {
      const result = await api<{ paymentStatus: string; expired?: boolean }>(
        "/api/payments/verify",
        { bookingId },
      );
      if (result.paymentStatus === "pending")
        toast.info(
          result.expired
            ? "Stripe checkout expired without payment."
            : "Stripe has not confirmed payment yet.",
        );
      else toast.success(`Payment status updated to ${result.paymentStatus}.`);
      onChecked();
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Unable to check payment.",
      );
    } finally {
      setChecking(false);
    }
  }
  return (
    <button
      type="button"
      className="block text-xs font-semibold text-emerald-800 underline cursor-pointer"
      disabled={checking}
      onClick={check}
    >
      {checking ? "Checking…" : "Check Stripe"}
    </button>
  );
}
