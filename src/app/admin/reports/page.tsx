import { TableSummary } from "@/components/admin-table-summary";
import { Truck, Wallet, Layers } from "lucide-react";
import { AdminStatus } from "@/components/admin-status";
import {
  adminPageSize,
  tableParams,
  type AdminTableParams,
} from "@/lib/admin-pagination";
import { literalSearch } from "@/lib/admin-search";
import {
  AdminPagination,
  AdminTableSearch,
} from "@/components/admin-pagination";
import { requireUser } from "@/lib/operations/security";
import { AdminPage } from "@/components/admin-page";
import { connectDB } from "@/lib/db";
import { Booking } from "@/lib/models";
import { gbp } from "@/lib/utils";
import Link from "next/link";
export default async function Reports({
  searchParams,
}: {
  searchParams: Promise<AdminTableParams>;
}) {
  const { page, q, offset } = tableParams(await searchParams);
  await requireUser("finance");
  await connectDB();
  const result = await Booking.aggregate([
    {
      $match: {
        paymentStatus: "paid",
        ...(q ? { status: literalSearch(q.replaceAll(" ", "_")) } : {}),
      },
    },
    {
      $group: {
        _id: "$status",
        count: { $sum: 1 },
        amount: { $sum: "$price.totalMinor" },
      },
    },
    { $sort: { count: -1, _id: 1 } },
  ]);
  const bookings = result.reduce((n, row) => n + row.count, 0);
  const value = result.reduce((n, row) => n + row.amount, 0);
  return (
    <AdminPage title="Booking reports">
      <TableSummary
        label="Booking report summary"
        items={[
          ["Paid bookings", bookings, Truck],
          ["Statuses", result.length, Layers],
          ["Total value", gbp(value), Wallet],
        ]}
      />
      <AdminTableSearch q={q} label="Search job statuses" />
      <div className="table-wrap">
        <table className="data-table">
          <thead>
            <tr>
              <th>Job status</th>
              <th>Paid bookings</th>
              <th>Value</th>
              <th>Actions</th>
            </tr>
          </thead>
          <tbody>
            {result.slice(offset, offset + adminPageSize).map((r) => (
              <tr key={r._id}>
                <td>
                  <AdminStatus status={r._id} />
                </td>
                <td>{r.count}</td>
                <td>{gbp(r.amount)}</td>
                <td>
                  <Link
                    className="text-sm font-semibold underline"
                    href={`/admin/jobs?status=${encodeURIComponent(String(r._id))}`}
                  >
                    View collections
                  </Link>
                </td>
              </tr>
            ))}
            {!result.length && (
              <tr>
                <td colSpan={4}>
                  {q ? "No matching statuses" : "No verified payments yet"}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
      <AdminPagination page={page} count={result.length} q={q} />
    </AdminPage>
  );
}
