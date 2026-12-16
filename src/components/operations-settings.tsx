"use client";
import {
  ValidatedInput,
  ValidatedTextarea,
} from "@/components/validated-field";
import { AdminSkeleton } from "./admin-skeleton";
import { useEffect, useState } from "react";
import { api, moneyInput } from "@/lib/operations/client";
import { Select } from "@/components/select";
type Policy = {
  approved: boolean;
  version: number;
  minAge: number;
  maxPoints: number;
  minimumMarginMinor: number;
  driverPayMode: "fixed" | "percentage";
  driverRateBps: number;
  note?: string;
};
export function OperationsSettings() {
  const [loading, setLoading] = useState(true);
  const [mode, setMode] = useState("fixed");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [policy, setPolicy] = useState<Policy | null>();
  useEffect(() => {
    void api<{ rows: Policy[] }>("/api/operations?view=policy&summary=0")
      .then(({ rows }) => {
        setPolicy(rows[0] ?? null);
        setMode(rows[0]?.driverPayMode ?? "fixed");
      })
      .catch((failure) => setMessage(failure.message))
      .finally(() => setLoading(false));
  }, []);
  if (loading)
    return <AdminSkeleton variant="form" label="Loading operational policy" />;
  if (policy === undefined) return <p role="alert">{message}</p>;
  return (
    <form
      className="platform-card platform-form"
      onSubmit={async (event) => {
        event.preventDefault();
        setBusy(true);
        setMessage("");
        const form = new FormData(event.currentTarget);
        try {
          const values = {
            minAge: Number(form.get("minAge")),
            maxPoints: Number(form.get("maxPoints")),
            minimumMarginMinor: moneyInput(form.get("margin")),
            driverPayMode:
              mode === "percentage"
                ? ("percentage" as const)
                : ("fixed" as const),
            driverRateBps:
              mode === "percentage"
                ? Math.round(Number(form.get("rate")) * 100)
                : 0,
            note: String(form.get("note")),
          };
          const { version } = await api<{ version: number }>(
            "/api/operations/policy",
            values,
          );
          setPolicy({ ...values, approved: true, version });
          setMessage("Operational policy approved and versioned.");
        } catch (failure) {
          setMessage(
            failure instanceof Error ? failure.message : "Unable to save",
          );
        } finally {
          setBusy(false);
        }
      }}
    >
      <h2>Owner sign-off</h2>
      <p>
        {policy?.approved
          ? `Current policy version: ${policy.version}.`
          : "Draft for owner review. These values are editable and only take effect after approval."}{" "}
        This policy gates driver activation and offers. Confirm the actual
        insurer, operating model and margin requirements before approving.
      </p>
      <div className="platform-form-grid">
        <label>
          Company minimum age
          <ValidatedInput
            type="number"
            name="minAge"
            className="input"
            min="18"
            max="70"
            defaultValue={policy?.minAge ?? 21}
            required
          />
        </label>
        <label>
          Maximum valid points
          <ValidatedInput
            type="number"
            name="maxPoints"
            className="input"
            min="0"
            max="6"
            defaultValue={policy?.maxPoints ?? 6}
            required
          />
        </label>
        <label>
          Minimum contribution margin (£)
          <ValidatedInput
            className="input"
            name="margin"
            defaultValue={((policy?.minimumMarginMinor ?? 1000) / 100).toFixed(
              2,
            )}
            type="number"
            min="0"
            step="0.01"
            required
          />
        </label>
        <label>
          Driver pay method
          <Select
            value={mode}
            onValueChange={setMode}
            options={[
              { value: "fixed", label: "Explicit fixed amount per offer" },
              {
                value: "percentage",
                label: "Percentage of eligible net revenue",
              },
            ]}
          />
        </label>
        {mode === "percentage" && (
          <label>
            Percentage of eligible net revenue
            <ValidatedInput
              className="input"
              name="rate"
              type="number"
              min="0.01"
              required
              max="100"
              step="0.01"
              defaultValue={
                policy?.driverRateBps ? policy.driverRateBps / 100 : undefined
              }
            />
          </label>
        )}
      </div>
      <label>
        Basis for approval
        <ValidatedTextarea
          className="input"
          name="note"
          defaultValue={
            policy?.note ??
            "Initial operating limits for driver eligibility and job offers. Review after the first month of collections."
          }
          required
          minLength={10}
          maxLength={1000}
        />
      </label>
      <p className="muted">
        Percentage uses revenue excluding VAT, refunds and declared pass-through
        charges. Every offered amount and policy version is frozen on the
        assignment. GPS, AI decisions and automatic payouts remain disabled.
      </p>
      <button className="btn btn-primary" disabled={busy}>
        {busy ? "Saving…" : "Approve policy"}
      </button>
      {message && <p role="status">{message}</p>}
    </form>
  );
}
