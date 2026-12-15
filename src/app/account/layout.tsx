import type { Metadata } from "next";
import { getSession } from "@/lib/auth";
import { redirect } from "next/navigation";
import { AccountNavigation } from "@/components/account-menu";
import "./account.css";

export const metadata: Metadata = { robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";
export default async function Layout({
  children,
}: {
  children: React.ReactNode;
}) {
  if (!(await getSession())) redirect("/login");
  return (
    <div className="customer-area">
      <div className="account-inner">
        <AccountNavigation />
        {children}
      </div>
    </div>
  );
}
