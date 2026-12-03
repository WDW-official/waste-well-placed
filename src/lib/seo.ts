import type { Metadata } from "next";

export const siteName = "Waste Well Placed";
export const siteOrigin = new URL(
  process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000",
).origin;
export const siteLogo = "/images/logo-original.png";

export const publicPages = {
  "/": [
    "Waste Removal & Rubbish Collection in London",
    "Book rubbish removal, furniture and appliance collections for homes and businesses in London and surrounding areas. Get a price or request a photo quote online.",
  ],
  "/services": [
    "Waste Removal Services",
    "Explore rubbish, furniture, appliance, garden and construction waste collection, plus home and office clearances from Waste Well Placed.",
  ],
  "/how-it-works": [
    "How Waste Collection Works",
    "Check your postcode, choose the right collection and book online. See how Waste Well Placed collects your waste and handles disposal.",
  ],
  "/areas": [
    "Waste Collection Areas",
    "Enter your postcode to check available waste collection services in your area and find the right booking option.",
  ],
  "/book": [
    "Book a Waste Collection",
    "Choose mixed waste by load, individual items or a photo quote. Check your postcode and arrange a waste collection online.",
  ],
  "/book/photo-quote": [
    "Request a Photo Quote for Waste Removal",
    "Upload photos of the waste you need collected and tell us about access so our team can prepare a collection quote.",
  ],
  "/business": [
    "Commercial Waste Collection",
    "Arrange commercial rubbish removal and office clearances for your business. Explore one-off collections and business support.",
  ],
  "/business/services": [
    "Business Waste Services",
    "Explore office clearances, commercial waste collection and property clearance services for your business.",
  ],
  "/business/enquire": [
    "Request a Business Collection Quote",
    "Tell Waste Well Placed what your business needs collected and where, so our team can help you arrange the right service.",
  ],
  "/business/portal": [
    "Business Collection Portal",
    "Find the Waste Well Placed business portal for managing collection bookings, sites, invoices and reports.",
  ],
  "/work-with-us": [
    "Waste Collection Driver Opportunities",
    "Find out how to apply to drive with Waste Well Placed, what the role involves and which documents you’ll need.",
  ],
  "/about": [
    "About Us",
    "Learn how Waste Well Placed arranges waste collections for homes and businesses, from online booking through to responsible disposal.",
  ],
  "/contact": [
    "Contact Us",
    "Get in touch with Waste Well Placed for help with a booking, waste removal questions or a business enquiry.",
  ],
  "/faq": [
    "Waste Collection FAQs",
    "Find answers about what we collect, booking changes and the documentation available after a Waste Well Placed collection.",
  ],
  "/reviews": [
    "Customer Reviews",
    "Read what Waste Well Placed customers say about their rubbish removal and clearance collections.",
  ],
  "/blog": [
    "Waste Advice & Updates",
    "Read waste collection advice, tips on preparing for a clearance and updates from Waste Well Placed.",
  ],
  "/privacy": [
    "Privacy Policy",
    "Read the Waste Well Placed privacy policy and learn how we handle personal information.",
  ],
  "/terms": [
    "Terms & Conditions",
    "Read the terms and conditions for Waste Well Placed bookings and waste collections.",
  ],
} as const;

export function publicMetadata(
  path: string,
  title: string,
  description: string,
  options: { image?: string; article?: boolean } = {},
): Metadata {
  const fullTitle = `${title} | ${siteName}`;
  const url = new URL(path, siteOrigin).href;
  const image = options.image || "/images/hero-team.jpg";
  return {
    title: { absolute: fullTitle },
    description,
    alternates: { canonical: url },
    openGraph: {
      type: options.article ? "article" : "website",
      siteName,
      locale: "en_GB",
      url,
      title: fullTitle,
      description,
      images: [image],
    },
    twitter: {
      card: "summary_large_image",
      title: fullTitle,
      description,
      images: [image],
    },
  };
}

export function pageMetadata(path: keyof typeof publicPages): Metadata {
  const [title, description] = publicPages[path];
  return publicMetadata(path, title, description);
}
