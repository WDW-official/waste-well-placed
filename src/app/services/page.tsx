import Image from "next/image";
import Link from "next/link";
import { SERVICES } from "@/lib/constants";
import { PageTitle } from "@/components/page-title";
import { pageMetadata } from "@/lib/seo";

export const metadata = pageMetadata("/services");

export default function Services() {
  return (
    <>
      <PageTitle
        title="Waste clearance services"
        desc="Everyday rubbish, single bulky items and larger clearances. Select a service to start."
      />
      <div className="container section grid-services">
        {SERVICES.map((s) => (
          <Link
            className="card service-card block overflow-hidden"
            href={`/services/${s.slug}`}
            key={s.slug}
          >
            <Image
              src={s.image}
              alt={s.title}
              width={410}
              height={220}
              className="w-full h-48 object-contain"
            />
            <div className="p-6">
              <h2 className="text-xl font-bold">{s.title}</h2>
              <p className="muted">{s.subtitle}</p>
              <span className="text-green-800 font-bold">View service →</span>
            </div>
          </Link>
        ))}
      </div>
    </>
  );
}
