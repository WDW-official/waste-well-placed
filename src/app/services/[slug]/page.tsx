import {
  SERVICES,
  itemBookingHref,
  isSpecialistLoadService,
  loadBookingHref,
} from "@/lib/constants";
import { notFound } from "next/navigation";
import Image from "next/image";
import Link from "next/link";
import { PageTitle } from "@/components/page-title";
import { publicMetadata } from "@/lib/seo";

export function generateStaticParams() {
  return SERVICES.map((s) => ({ slug: s.slug }));
}
export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const service = SERVICES.find((entry) => entry.slug === slug);
  if (!service) notFound();
  return publicMetadata(
    `/services/${service.slug}`,
    `${service.title.replace(/waste$/, "waste collection")} in London`,
    `${service.subtitle}. Check your postcode and explore ${service.title.toLowerCase()} collection options in London and surrounding areas.`,
    { image: service.image },
  );
}
export default async function ServicePage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const service = SERVICES.find((s) => s.slug === slug);
  if (!service) notFound();
  const photo = ["house", "office"].includes(slug);
  return (
    <>
      <PageTitle
        back={{ href: "/services", label: "All services" }}
        eyebrow="Our services"
        title={service.title}
        desc={`${service.subtitle}. Tell us what needs collecting and we'll guide you to the right option.`}
      />
      <div className="container section grid md:grid-cols-2 gap-12 items-center">
        <Image
          className="rounded-3xl w-full object-contain"
          src={service.image}
          width={610}
          height={420}
          alt={service.title}
        />
        <div>
          <h2 className="heading">
            Easy booking for {service.title.toLowerCase()}
          </h2>
          <p className="muted mt-4">
            We collect suitable household and commercial waste, subject to your
            location, access and waste type. Restricted or hazardous materials
            require a bespoke assessment.
          </p>
          <div className="flex gap-4 flex-wrap mt-6">
            <Link
              className="btn btn-primary"
              href={
                photo
                  ? "/book/photo-quote"
                  : slug === "general-waste" || isSpecialistLoadService(slug)
                    ? loadBookingHref(slug)
                    : itemBookingHref(slug)
              }
            >
              {photo ? "Request a quote" : "See booking options"}
            </Link>
            <Link className="btn btn-outline" href="/contact">
              Speak to us
            </Link>
          </div>
        </div>
      </div>
    </>
  );
}
