import { connectDB } from "@/lib/db";
import { Post } from "@/lib/models";
import { notFound } from "next/navigation";
import { PageTitle } from "@/components/page-title";
import { publicMetadata, publicPages } from "@/lib/seo";
import { cache } from "react";

const getPublishedPost = cache(async (slug: string) => {
  await connectDB();
  const post = await Post.findOne({ slug, published: true }).lean();
  if (!post) notFound();
  return post;
});

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const post = await getPublishedPost(slug);
  return publicMetadata(
    `/blog/${encodeURIComponent(slug)}`,
    post.title || "Waste Advice",
    post.excerpt?.trim() ||
      post.body?.trim().slice(0, 155) ||
      publicPages["/blog"][1],
    { article: true, image: post.image ?? undefined },
  );
}

export default async function Article({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const post = await getPublishedPost(slug);
  return (
    <>
      <PageTitle
        back={{ href: "/blog", label: "Blog" }}
        title={post.title ?? "Waste advice"}
      />
      <article className="article section px-6 whitespace-pre-line">
        {post.body}
      </article>
    </>
  );
}
