import { BackLink } from "@/components/back-link";
import { getSession } from "@/lib/auth";
import { CustomerBookings } from "@/components/customer-bookings";
import { redirect } from "next/navigation";
import Link from "next/link";
import { Plus } from "lucide-react";
export default async function MyBookings() {
  const user = await getSession();
  if (!user) redirect("/login");
  return (
    <>
      <BackLink href="/account" label="Overview" />
      <div className="account-section-heading">
        <h1>My bookings</h1>
        <Link href="/book">
          <Plus size={17} />
          Book again
        </Link>
      </div>
      <CustomerBookings userId={user.id} />
    </>
  );
}
