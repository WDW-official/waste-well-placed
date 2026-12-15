import { PageTitle } from "@/components/page-title";
import { pageMetadata } from "@/lib/seo";

export const metadata = pageMetadata("/about");

const contentWidth = "mx-auto max-w-[820px] px-6 sm:px-8";

export default function Page() {
  return (
    <>
      <PageTitle
        contentClassName={contentWidth}
        title="About Waste Well Placed"
        desc="A simpler way to organise responsible waste collection."
      />
      <article className={`article py-12 md:py-16 ${contentWidth}`}>
        <p>
          Waste Well Placed is building a convenient UK waste collection
          experience for homes and businesses. Customers can describe their
          waste, check availability, book a collection and stay informed
          throughout the process.
        </p>
        <h2>Our commitment</h2>
        <p>
          Transparency, careful handling and responsible disposal guide our
          approach. Formal licence numbers, insurance certificates and verified
          recycling statistics should be published once supplied and
          independently checked by the business.
        </p>
      </article>
    </>
  );
}
