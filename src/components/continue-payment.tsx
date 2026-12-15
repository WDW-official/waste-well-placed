import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { paymentDeadline } from "@/lib/booking-payment";

export function ContinuePayment({
  booking,
}: {
  booking: Parameters<typeof paymentDeadline>[0] & { _id: unknown };
}) {
  const deadline = paymentDeadline(booking);
  const expired =
    (booking.status === "expired" &&
      booking.paymentStatus === "pending") ||
    (deadline && deadline.getTime() <= Date.now());
  if (!deadline && !expired) return null;
  return (
    <div className="resume-payment">
      <Link
        className="btn btn-primary"
        prefetch={false}
        href={`/account/bookings/${booking._id}/continue`}
      >
        {expired ? "Rebook with saved details" : "Continue payment"}{" "}
        <ArrowRight size={17} aria-hidden />
      </Link>
    </div>
  );
}
