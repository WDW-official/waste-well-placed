import { notFound } from "next/navigation";
import { getSession } from "@/lib/auth";
import { permitted } from "@/lib/operations/policy";
import { OperationsPolicy } from "@/lib/operations/models";
import { User } from "@/lib/models";
import Link from "next/link";
import { OperationsLayout } from "@/components/operations-layout";
import { OperationsSettings } from "@/components/operations-settings";
export default async function Settings() {
  const user = await getSession();
  if (!user || !permitted(user.role, "drivers")) notFound();
  if (!permitted(user.role, "policy")) {
    const [policy, owner] = await Promise.all([
      OperationsPolicy.findOne({ key: "operations" })
        .select("approved version")
        .lean(),
      User.exists({ role: "superadmin" }),
    ]);
    return (
      <OperationsLayout title="Operational policy">
        <section className="platform-card">
          <h2>
            {policy?.approved
              ? "Approved · Version " + policy.version
              : "Awaiting owner approval"}
          </h2>
          <p className="my-3">
            You have read-only access. Only an Owner can approve or change this
            policy.
          </p>
          {!policy?.approved && (
            <p className="platform-notice">
              {owner
                ? "Ask the Owner to open Settings → Operational policy and select Approve policy."
                : "No Owner account is configured. An Owner must be assigned before drivers can be activated."}
            </p>
          )}
          <Link className="btn btn-outline mt-4" href="/admin/drivers">
            Back to drivers
          </Link>
        </section>
      </OperationsLayout>
    );
  }
  return (
    <OperationsLayout title="Operational policy">
      <p className="mb-5">
        Looking for company details, VAT or the draft policies?{" "}
        <Link className="font-semibold underline" href="/admin/settings">
          Open Settings
        </Link>
      </p>
      <OperationsSettings />
    </OperationsLayout>
  );
}
