import { BackLink } from "@/components/back-link";
import { getSession } from "@/lib/auth";
import { Booking, Payment, Slot } from "@/lib/models";
import { connectDB } from "@/lib/db";
import { paymentDeadline } from "@/lib/booking-payment";
import { londonDate } from "@/lib/collection-slots";
import { getLoad } from "@/lib/constants";
import { gbp } from "@/lib/utils";
import { ResumeBooking } from "@/components/resume-booking";
import { CollectionCharges } from "@/components/collection-charges";
import { notFound, redirect } from "next/navigation";

export default async function ContinueBooking({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const user = await getSession();
  if (!user || !/^[a-f\d]{24}$/i.test(id)) notFound();
  await connectDB();
  const b = await Booking.findOne({ _id: id, userId: user.id }).lean();
  if (!b) notFound();
  const deadline = paymentDeadline(b);
  if (
    !deadline &&
    !(String(b.status) === "expired" && b.paymentStatus === "pending")
  )
    redirect(`/account/bookings/${id}`);
  const timeLeft = (deadline?.getTime() ?? 0) - Date.now();
  const expired =
    timeLeft <= 0 ||
    (timeLeft < 1800000 && !(await Payment.exists({ bookingId: b._id })));
  const slot = b.slotId
    ? await Slot.findById(b.slotId).select("start end").lean()
    : null;
  const start = slot?.start ?? b.scheduledAt;
  const timeFormat = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Europe/London",
    hour: "2-digit",
    minute: "2-digit",
  });
  const when = start
    ? [
        start.toLocaleDateString("en-GB", {
          timeZone: "Europe/London",
          dateStyle: "medium",
        }),
        timeFormat.format(start) +
          (slot?.end ? " – " + timeFormat.format(slot.end) : ""),
      ].join(", ")
    : "Not scheduled";
  const photo = !!b.quoteId || b.kind === "photo";
  const load = b.loadKey || undefined;
  const rates = b.price?.surcharges;
  return (
    <>
      <BackLink
        href={`/account/bookings/${id}`}
        label={`Booking ${b.reference}`}
      />
      <h1>{expired ? "Use saved booking details" : "Review & pay"}</h1>
      <ResumeBooking
        bookingId={id}
        deadline={expired ? 0 : deadline!.getTime()}
        photo={photo}
        when={when}
        hasPhotos={!!b.photos?.length}
        unknownExtras={
          !photo &&
          b.stairs == null &&
          b.longCarry == null &&
          !!b.price?.surchargeMinor
        }
        draft={{
          contact: {
            name: b.contact?.name || user.name,
            email: b.contact?.email || user.email,
            phone: b.contact?.phone || user.phone,
            business: !!b.contact?.business,
            whatsapp: !!b.contact?.whatsapp,
          },
          address: {
            line1: b.address?.line1 ?? "",
            city: b.address?.city ?? "",
            postcode: b.address?.postcode ?? "",
            notes: b.address?.notes ?? "",
          },
          postcode: b.address?.postcode ?? "",
          date:
            start && londonDate(start) >= londonDate()
              ? londonDate(start)
              : undefined,
          kind: load ? "load" : "items",
          loadKey: load,
          selected: !!load,
          items: photo
            ? []
            : b.items.flatMap((x) =>
                x.key && x.qty ? [{ key: x.key, qty: x.qty }] : [],
              ),
          stairs: b.stairs ?? !!rates?.stairs,
          longCarry: b.longCarry ?? !!rates?.longCarry,
          specialHandling: false,
        }}
      >
        <h2>
          {photo ? "Photo quote" : getLoad(load)?.title || "Collection summary"}
        </h2>
        <div className="space-y-3">
          {b.items.map((item, index) => (
            <div key={index} className="resume-line">
              <span>
                {item.qty} × {item.title || item.key}
              </span>
              <strong>{gbp((item.qty ?? 1) * (item.unitMinor ?? 0))}</strong>
            </div>
          ))}
          <CollectionCharges
            surchargeMinor={b.price?.surchargeMinor ?? 0}
            surcharges={
              rates
                ? {
                    area: rates.area ?? 0,
                    stairs: rates.stairs ?? 0,
                    longCarry: rates.longCarry ?? 0,
                    specialHandling: rates.specialHandling ?? 0,
                  }
                : undefined
            }
          />
          <div className="resume-line">
            <span>VAT</span>
            <strong>{gbp(b.price?.vatMinor ?? 0)}</strong>
          </div>
          <div className="resume-line border-t pt-4 text-xl font-bold">
            <span>{expired ? "Previous total" : "Total"}</span>
            <strong>{gbp(b.price?.totalMinor ?? 0)}</strong>
          </div>
        </div>
      </ResumeBooking>
    </>
  );
}
