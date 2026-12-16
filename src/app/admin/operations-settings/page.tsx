import Link from "next/link";
import { OperationsLayout } from "@/components/operations-layout";
import { OperationsSettings } from "@/components/operations-settings";
export default function Settings() {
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
