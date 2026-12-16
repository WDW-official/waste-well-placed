import { PageTitle } from "@/components/page-title";
import Link from "next/link";
import { pageMetadata } from "@/lib/seo";

export const metadata = pageMetadata("/business/portal");

export default function Portal() {
  return (
    <>
      <PageTitle
        back={{ href: "/business", label: "Business" }}
        title="Business collection portal"
        desc="Manage linked sites, collection history and records from one workspace."
      />
      <div className="container section">
        <Link href="/portal" className="btn btn-primary">
          Go to business portal
        </Link>
      </div>
    </>
  );
}
