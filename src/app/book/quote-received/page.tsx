import { PageTitle } from "@/components/page-title";
import { BackLink } from "@/components/back-link";
export default async function QuoteReceived({
  searchParams,
}: {
  searchParams: Promise<{ ref?: string }>;
}) {
  const { ref } = await searchParams;
  return (
    <>
      <PageTitle
        title="Quote request received"
        desc="Our team will review your enquiry and contact you using the details supplied."
      />
      <div className="container section max-w-xl">
        <p className="card p-7">
          Your reference: <strong>{(ref || "").replace(/[^\w-]/g, "")}</strong>
        </p>
        <div className="mt-5">
          <BackLink href="/" label="Home" />
        </div>
      </div>
    </>
  );
}
