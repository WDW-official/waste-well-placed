import { OperationsLayout } from "@/components/operations-layout";
import { JobCockpit } from "@/components/job-cockpit";
export default async function Page({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ tab?: string }>;
}) {
  const [{ id }, { tab }] = await Promise.all([params, searchParams]);
  return (
    <OperationsLayout title="Collection record">
      <JobCockpit
        id={id}
        initialTab={tab === "dispatch" ? "Dispatch" : "Summary"}
      />
    </OperationsLayout>
  );
}
