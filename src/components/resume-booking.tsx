"use client";
import { useState, useEffect } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  RequiredCheck,
  ValidatedInput,
  ValidatedTextarea,
} from "./validated-field";
import {
  clearDraft,
  saveDraft,
  openCheckout,
  request,
  type BookingDraft,
} from "@/lib/booking-client";

type SavedDraft = BookingDraft &
  Required<Pick<BookingDraft, "address" | "contact">>;
export function ResumeBooking({
  bookingId,
  draft,
  when,
  deadline,
  photo,
  hasPhotos,
  unknownExtras,
  children,
}: {
  bookingId: string;
  draft: SavedDraft;
  when: string;
  deadline: number;
  photo: boolean;
  hasPhotos: boolean;
  unknownExtras: boolean;
  children: React.ReactNode;
}) {
  const router = useRouter();
  const expired = !deadline;
  const [busy, setBusy] = useState(false);
  const [accepted, setAccepted] = useState(false);
  const [error, setError] = useState("");
  const { contact, address } = draft;
  useEffect(() => {
    if (!deadline) return;
    const timer = setTimeout(
      () => router.refresh(),
      Math.max(0, deadline - Date.now()),
    );
    return () => clearTimeout(timer);
  }, [deadline, router]);
  return (
    <form
      className="resume-form"
      onSubmit={async (event) => {
        event.preventDefault();
        if (busy || (!expired && !accepted)) return;
        const values = new FormData(event.currentTarget);
        const fields = {
          name: String(values.get("name")).trim(),
          phone: String(values.get("phone")).trim(),
          notes: String(values.get("notes")).trim(),
        };
        setBusy(true);
        setError("");
        try {
          if (expired) {
            clearDraft();
            saveDraft({
              ...draft,
              contact: { ...contact, name: fields.name, phone: fields.phone },
              address: { ...address, notes: fields.notes },
            });
            router.push(photo ? "/book/photo-quote" : "/book/details");
            return;
          }
          if (
            fields.name !== contact.name ||
            fields.phone !== contact.phone ||
            fields.notes !== address.notes
          )
            await request(`/api/bookings/${bookingId}`, fields, "PATCH");
          await openCheckout(bookingId);
        } catch (failure) {
          setBusy(false);
          setError(
            failure instanceof Error
              ? failure.message
              : "Unable to continue. Please try again.",
          );
        }
      }}
    >
      <section className="card platform-form">
        <h2>Collection details</h2>
        <label>
          Full name
          <ValidatedInput
            className="input"
            name="name"
            defaultValue={contact.name}
            required
            minLength={2}
            maxLength={100}
          />
        </label>
        <label>
          Email
          <input className="input" readOnly value={contact.email} />
        </label>
        <label>
          Phone number
          <ValidatedInput
            className="input"
            type="tel"
            name="phone"
            defaultValue={contact.phone}
            required
            maxLength={30}
          />
        </label>
        <label>
          Collection address
          <textarea
            className="input"
            readOnly
            rows={2}
            value={[address.line1, address.city, address.postcode]
              .filter(Boolean)
              .join(", ")}
          />
        </label>
        <label>
          {expired ? "Previous collection time" : "Collection time"}
          <span className="resume-time">{when}</span>
        </label>
        <label>
          Access notes (optional)
          <ValidatedTextarea
            className="input"
            name="notes"
            rows={2}
            maxLength={500}
            defaultValue={address.notes}
          />
        </label>
      </section>
      <aside className="card platform-form">
        {children}
        {expired ? (
          <div className="space-y-2 text-sm">
            <p>
              The original payment window has closed.{" "}
              {photo
                ? "Request a fresh quote with your saved details."
                : "Review your saved details and select a new slot. We’ll check current prices."}
            </p>
            {unknownExtras && (
              <p>
                Please reselect any handling extras. This booking only stored
                the total charge.
              </p>
            )}
            {hasPhotos && (
              <p>
                Photos stay with your original booking. Please add them again if
                needed.
              </p>
            )}
            <p>Continuing will replace your current booking draft.</p>
          </div>
        ) : (
          <RequiredCheck
            labelClass="platform-checkbox"
            checked={accepted}
            onChange={(e) => setAccepted(e.target.checked)}
            prompt="Confirm the details and terms before paying."
          >
            <span>
              I confirm these details and agree to the{" "}
              <Link className="underline" href="/terms" target="_blank">
                terms
              </Link>{" "}
              and{" "}
              <Link className="underline" href="/privacy" target="_blank">
                privacy information
              </Link>
              .
            </span>
          </RequiredCheck>
        )}
        {error && (
          <p role="alert" className="field-error">
            {error}
          </p>
        )}
        <button
          className="btn btn-primary"
          disabled={busy || (!expired && !accepted)}
        >
          {busy
            ? "Please wait…"
            : expired
              ? "Continue with saved details"
              : "Continue to secure payment"}
        </button>
      </aside>
    </form>
  );
}
