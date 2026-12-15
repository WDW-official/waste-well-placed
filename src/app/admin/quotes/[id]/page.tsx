import { OperationsLayout } from "@/components/operations-layout";
import { QuoteReview } from "@/components/quote-review";
export default async function Page({
  params,
  searchParams,
}: {
  searchParams: Promise<{ action?: string }>;
  params: Promise<{ id: string }>;
}) {
  const { action } = await searchParams;
  return (
    <OperationsLayout title="Review photo quotation">
      <QuoteReview key={action} action={action} id={(await params).id} />
    </OperationsLayout>
  );
}
