import { getSession, isStaff } from "@/lib/auth";
import { connectDB } from "@/lib/db";
import { Booking } from "@/lib/models";
import { DashLayout } from "@/components/dash-layout";
export default async function History() {
  const u = await getSession();
  await connectDB();
  const jobs = await Booking.find(
    isStaff(u!.role)
      ? { status: "completed" }
      : { assignedCrewId: u!.id, status: "completed" },
  )
    .sort({ updatedAt: -1 })
    .limit(100)
    .select("reference address updatedAt")
    .lean();
  return (
    <DashLayout
      back={{ href: "/crew", label: "Current jobs" }}
      type="Collection crew"
      title="Completed collections"
      links={[
        { name: "Current jobs", href: "/crew" },
        { name: "History", href: "/crew/history" },
      ]}
    >
      <div className="card p-6">
        {jobs.map((j) => (
          <p className="py-3 border-b" key={String(j._id)}>
            {j.reference} — {j.address?.postcode}
          </p>
        ))}
        {!jobs.length && <p>No completed jobs.</p>}
      </div>
    </DashLayout>
  );
}
