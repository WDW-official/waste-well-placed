import type { MetadataRoute } from "next";
import { SERVICES } from "@/lib/constants";
import { connectDB } from "@/lib/db";
import { Post } from "@/lib/models";
import { publicPages, siteOrigin } from "@/lib/seo";

export const dynamic = "force-dynamic";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const paths = [
    ...Object.keys(publicPages),
    ...SERVICES.map(({ slug }) => `/services/${slug}`),
  ];
  const entries: MetadataRoute.Sitemap = paths.map((path) => ({
    url: new URL(path, siteOrigin).href,
  }));

  try {
    await connectDB();
    const posts = await Post.find({ published: true })
      .select("slug updatedAt -_id")
      .lean<{ slug?: string; updatedAt?: Date }[]>();
    for (const post of posts) {
      if (!post.slug) continue;
      entries.push({
        url: new URL(`/blog/${encodeURIComponent(post.slug)}`, siteOrigin).href,
        lastModified: post.updatedAt,
      });
    }
  } catch {
    // Keep the public page and service URLs available during a database outage.
  }

  return entries;
}
