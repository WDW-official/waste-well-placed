import { ContinuePayment } from "@/components/continue-payment";
import { Booking } from "@/lib/models";
import { connectDB } from "@/lib/db";
import { gbp } from "@/lib/utils";
import Link from "next/link";
import { CalendarDays, ChevronRight, MapPin, Truck } from "lucide-react";

const date = new Intl.DateTimeFormat("en-GB", {
  day: "numeric",
  month: "short",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
  timeZone: "Europe/London",
});

export async function CustomerBookings({
  userId,
  recent = false,
}: {
  userId: string;
  recent?: boolean;
}) {
  await connectDB();
  const bookings = await Booking.find({ userId })
    .select(
      "reference scheduledAt address.postcode price.totalMinor status paymentStatus checkoutExpiresAt createdAt slotReleasedAt",
    )
    .sort({ createdAt: -1 })
    .limit(recent ? 2 : 100)
    .lean();
  if (!bookings.length)
    return (
      <div className="account-empty">
        <CalendarDays aria-hidden size={27} />
        <h3>No bookings yet</h3>
        <p>Your collection dates and progress will appear here.</p>
        {!recent && (
          <Link href="/book" className="btn btn-primary">
            Book a collection
          </Link>
        )}
      </div>
    );
  return (
    <div className="customer-bookings">
      {bookings.map((b) => {
        return (
          <article className="customer-booking-row" key={String(b._id)}>
            <Link
              className="customer-booking"
              href={`/account/bookings/${b._id}`}
            >
              <span className="account-symbol">
                <Truck size={24} aria-hidden />
              </span>
              <div className="booking-info">
                <div>
                  <strong>{b.reference}</strong>
                  <span className="collection-state" data-status={b.status}>
                    {b.status.replaceAll("_", " ")}
                  </span>
                </div>
                <div className="booking-location">
                  <span>
                    <CalendarDays size={15} aria-hidden />
                    {b.scheduledAt
                      ? date.format(b.scheduledAt)
                      : "Not scheduled"}
                  </span>
                  {b.address?.postcode && (
                    <span>
                      <MapPin size={15} aria-hidden />
                      {b.address.postcode}
                    </span>
                  )}
                </div>
              </div>
              <div className="booking-payment">
                <strong>{gbp(b.price?.totalMinor ?? 0)}</strong>
                <span>{b.paymentStatus.replaceAll("_", " ")}</span>
              </div>
              <ChevronRight className="booking-arrow" size={20} aria-hidden />
            </Link>
            <ContinuePayment booking={b} />
          </article>
        );
      })}
    </div>
  );
}
