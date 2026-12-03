import type { MetadataRoute } from "next";
import { siteOrigin } from "@/lib/seo";
export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      {
        userAgent: "*",
        allow: "/",
        disallow: [
          "/admin",
          "/account",
          "/crew",
          "/driver",
          "/quote/",
          "/portal",
          "/api",
        ],
      },
    ],
    sitemap: `${siteOrigin}/sitemap.xml`,
  };
}
