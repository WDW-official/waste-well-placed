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
  const tabs = {
    dispatch: "Dispatch",
    payments: "Quote & payments",
    evidence: "Evidence",
    history: "Comms & history",
  } as const;
  const initialTab =
    tab && Object.hasOwn(tabs, tab)
      ? tabs[tab as keyof typeof tabs]
      : "Summary";
  return (
    <OperationsLayout title="Collection record">
      <JobCockpit id={id} initialTab={initialTab} />
    </OperationsLayout>
  );
}
