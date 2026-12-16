import Link from "next/link";
import { getSession } from "@/lib/auth";
import { permitted } from "@/lib/operations/policy";
import { OperationsLayout } from "@/components/operations-layout";
import { CompanySettings } from "@/components/company-settings";
export default async function Settings() {
  const user = await getSession();
  return (
    <OperationsLayout title="Settings">
      {user && permitted(user.role, "drivers") && (
        <section className="platform-card mb-4 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2>Operational policy</h2>
            <p>
              Driver eligibility, pay and minimum margin. Only an Owner can
              approve changes.
            </p>
          </div>
          <Link className="btn btn-primary" href="/admin/operations-settings">
            Open operational policy
          </Link>
        </section>
      )}
      <CompanySettings />
    </OperationsLayout>
  );
}
