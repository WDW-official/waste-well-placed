import { PageTitle } from "@/components/page-title";
import { EnquiryForm } from "@/components/enquiry-form";
import { pageMetadata } from "@/lib/seo";

export const metadata = pageMetadata("/business/enquire");

export default function Enquire() {
  return (
    <>
      <PageTitle
        back={{ href: "/business", label: "Business" }}
        title="Business collection enquiry"
        desc="Share details of your premises, waste stream and preferred frequency."
      />
      <div className="container section max-w-3xl">
        <EnquiryForm type="business" />
      </div>
    </>
  );
}
