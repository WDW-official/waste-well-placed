import type { Metadata } from "next";
import { Suspense } from "react";
import "./globals.css";
import { Header } from "@/components/header";
import { Footer } from "@/components/footer";
import { SiteFrame } from "@/components/site-frame";
import { ScrollToTop } from "@/components/scroll-to-top";
import { Toaster } from "sonner";
import { publicPages, siteName, siteOrigin } from "@/lib/seo";
export const metadata: Metadata = {
  metadataBase: new URL(siteOrigin),
  title: {
    default: siteName,
    template: `%s | ${siteName}`,
  },
  description: publicPages["/"][1],
  applicationName: siteName,
};
export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en-GB">
      <body>
        <Suspense fallback={null}>
          <ScrollToTop />
        </Suspense>
        <SiteFrame header={<Header />} footer={<Footer />}>
          {children}
        </SiteFrame>
        <Toaster richColors position="top-right" />
      </body>
    </html>
  );
}
