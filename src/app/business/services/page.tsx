import { PageTitle } from "@/components/page-title";
import Link from "next/link";
import { pageMetadata } from "@/lib/seo";

export const metadata = pageMetadata("/business/services");

export default function Services() {
  return (
    <>
      <PageTitle
        back={{ href: "/business", label: "Business" }}
        title="Business waste services"
      />
      <div className="container section">
        <p className="muted mb-5">
          Office clearances, furniture removal, site waste and other managed
          collections are assessed based on service location and waste
          classification.
        </p>
        <Link className="btn btn-primary" href="/business/enquire">
          Get a tailored quote
        </Link>
      </div>
    </>
  );
}
