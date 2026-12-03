import { pageMetadata } from "@/lib/seo";

export const metadata = pageMetadata("/areas");

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
