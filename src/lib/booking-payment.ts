type CheckoutBooking = {
  status: string;
  paymentStatus: string;
  slotReleasedAt?: Date | null;
  checkoutExpiresAt?: Date | null;
  createdAt: Date;
};

export function paymentDeadline(booking: CheckoutBooking) {
  if (
    booking.status !== "pending_payment" ||
    booking.paymentStatus !== "pending" ||
    booking.slotReleasedAt
  )
    return null;
  return (
    booking.checkoutExpiresAt ??
    new Date(booking.createdAt.getTime() + 3600_000)
  );
}
