import { BackLink } from "@/components/back-link";
import Link from "next/link";
import { getSession } from "@/lib/auth";
import { connectDB } from "@/lib/db";
import { Booking } from "@/lib/models";
export default async function Documents() {
  const u = await getSession();
  await connectDB();
  const rows = await Booking.find({
    userId: u?.id,
    status: { $in: ["verified", "closed"] },
  })
    .sort({ createdAt: -1 })
    .select("reference")
    .lean();
  return (
    <>
      <BackLink href="/account" label="Overview" />
      <h1>My documents</h1>
      <div className="card p-7">
        {rows.map((r) => (
          <p key={String(r._id)} className="py-3 border-b">
            <Link href={`/api/documents/${r._id}`} className="account-download">
              Collection record {r.reference} <span>Download ↓</span>
            </Link>
          </p>
        ))}
        {rows.length === 0 && (
          <p className="muted">No completed collection records yet.</p>
        )}
      </div>
    </>
  );
}
