import { collectionExtras } from "@/lib/collection-extras";
import type { BookingDraft } from "@/lib/booking-client";
import { gbp } from "@/lib/utils";

export function CollectionCharges({
  surcharges,
  surchargeMinor,
  selected,
}: Pick<
  NonNullable<BookingDraft["estimate"]>,
  "surcharges" | "surchargeMinor"
> & {
  selected?: Pick<BookingDraft, "stairs" | "longCarry" | "specialHandling">;
}) {
  if (!surchargeMinor && !collectionExtras.some(({ key }) => selected?.[key]))
    return null;
  const estimated =
    !!surcharges?.specialHandling || !!selected?.specialHandling;
  return (
    <div className="space-y-2 text-sm">
      {surcharges &&
        [
          ...collectionExtras,
          { key: "area", label: "Area surcharge" } as const,
        ].map(({ key, label }) =>
          surcharges[key] > 0 || (key !== "area" && selected?.[key]) ? (
            <div className="flex justify-between gap-2" key={key}>
              <span>{label}</span>
              <span>+{gbp(surcharges[key])}</span>
            </div>
          ) : null,
        )}
      <div className="flex justify-between gap-2 font-semibold">
        <span>{estimated ? "Estimated extras" : "Extra charges"}</span>
        <span>{gbp(surchargeMinor)}</span>
      </div>
      {estimated && (
        <p className="text-xs">
          We’ll confirm the specialist handling price after assessment.
        </p>
      )}
    </div>
  );
}
