"use client";

import { usePathname } from "next/navigation";
import { SessionProvider } from "./account-menu";
import { SiteMotion } from "./site-motion";
import { FloatingActions } from "./basket";

export function SiteFrame({
  header,
  footer,
  children,
}: {
  header: React.ReactNode;
  footer: React.ReactNode;
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  if (pathname === "/admin" || pathname.startsWith("/admin/")) return children;
  if (pathname === "/driver" || pathname.startsWith("/driver/"))
    return (
      <main id="main-content" className="driver-shell">
        {children}
      </main>
    );
  return (
    <SessionProvider>
      {header}
      <main id="main-content">{children}</main>
      {pathname !== "/account" && !pathname.startsWith("/account/") && footer}
      <SiteMotion />
      <FloatingActions />
    </SessionProvider>
  );
}
