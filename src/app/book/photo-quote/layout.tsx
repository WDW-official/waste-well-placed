import { pageMetadata } from "@/lib/seo";

export const metadata = pageMetadata("/book/photo-quote");

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
