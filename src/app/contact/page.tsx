import { PageTitle } from "@/components/page-title";
import { EnquiryForm } from "@/components/enquiry-form";
import { pageMetadata } from "@/lib/seo";

export const metadata = pageMetadata("/contact");

export default function Contact() {
  return (
    <>
      <PageTitle
        title="Get in touch"
        desc="Questions about collection, supported items or coverage? Send us a message."
      />
      <div className="container section max-w-3xl">
        <EnquiryForm type="contact" />
      </div>
    </>
  );
}
