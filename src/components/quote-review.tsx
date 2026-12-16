"use client";
import { RecordHeader, RecordFacts, contactLink } from "./admin-detail";
import {
  ValidatedInput,
  ValidatedTextarea,
} from "@/components/validated-field";
import { useEffect, useState } from "react";
import Link from "next/link";
import { api, moneyInput, localDate } from "@/lib/operations/client";
import { parseQuoteLines } from "@/lib/operations/quote-lines";
import { gbp } from "@/lib/utils";
import { quoteActions } from "@/lib/operations/quote-actions";
import { Select } from "@/components/select";
type Quote = {
  _id: string;
  reference: string;
  version: number;
  status: string;
  customer?: { name?: string; email?: string; phone?: string };
  details?: {
    notes?: string;
    timing?: string;
    collectionDetails?: {
      propertyType?: string;
      floor?: string;
      parking?: string;
    };
  };
  address?: { line1?: string; city?: string; postcode?: string };
  photos: { secureUrl: string }[];
  priceMinor?: number;
  vatMinor?: number;
  totalMinor?: number;
  validUntil?: string;
  bookingId?: string;
};
export function QuoteReview({ id, action }: { id: string; action?: string }) {
  const [quote, setQuote] = useState<Quote | null>(null);
  const [error, setError] = useState("");
  const initialAction = quoteActions.find((option) => option.value === action);
  const [status, setStatus] = useState(initialAction?.value ?? "reviewing");
  useEffect(() => {
    if (quote && initialAction)
      document
        .getElementById("quote-action")
        ?.scrollIntoView({ block: "center" });
  }, [quote, initialAction]);
  const [busy, setBusy] = useState(false);
  async function load() {
    try {
      setQuote(
        (await api<{ quote: Quote }>(`/api/operations/quotes/${id}`)).quote,
      );
    } catch (failure) {
      setError(
        failure instanceof Error ? failure.message : "Quote unavailable",
      );
    }
  }
  useEffect(() => {
    void load(); // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);
  if (!quote) return <p role="status">{error || "Loading quotation…"}</p>;
  return (
    <div className="platform-stack admin-detail">
      <RecordHeader
        kind="quote"
        title={quote.reference}
        status={quote.status}
        items={[
          ["Customer", quote.customer?.name],
          [
            "Current price",
            quote.totalMinor === undefined
              ? "Not yet quoted"
              : gbp(quote.totalMinor),
          ],
          [
            "Valid until",
            quote.validUntil ? localDate(quote.validUntil) : "No expiry set",
          ],
        ]}
      >
        {quote.bookingId && (
          <Link
            className="btn btn-outline mt-4"
            href={"/admin/jobs/" + quote.bookingId}
          >
            Open linked collection
          </Link>
        )}
      </RecordHeader>
      <section className="platform-card">
        <h2>Collection details</h2>
        <RecordFacts
          hideEmpty
          items={[
            ["Email", contactLink(quote.customer?.email, "mailto")],
            ["Phone", contactLink(quote.customer?.phone, "tel")],
            [
              "Address",
              [
                quote.address?.line1,
                quote.address?.city,
                quote.address?.postcode,
              ]
                .filter(Boolean)
                .join(", "),
            ],
            ["Timing", quote.details?.timing?.replaceAll("-", " ")],
            ["Property", quote.details?.collectionDetails?.propertyType],
            ["Floor", quote.details?.collectionDetails?.floor],
            ["Parking", quote.details?.collectionDetails?.parking],
            ["Customer notes", quote.details?.notes],
          ]}
        />
      </section>
      <section className="platform-card">
        <h2>Customer photos</h2>
        <div className="platform-photos">
          {quote.photos.map((photo) => (
            <a
              key={photo.secureUrl}
              href={photo.secureUrl}
              target="_blank"
              rel="noreferrer"
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={photo.secureUrl} alt="Customer waste for quotation" />
            </a>
          ))}
        </div>
        {!quote.photos.length && <p>No customer photos were supplied.</p>}
      </section>
      {!["accepted", "rejected", "expired"].includes(quote.status) && (
        <form
          id="quote-action"
          className="platform-card platform-form"
          onSubmit={async (event) => {
            event.preventDefault();
            setBusy(true);
            setError("");
            const values = new FormData(event.currentTarget);
            try {
              const lines =
                status === "awaiting_customer"
                  ? parseQuoteLines(String(values.get("lines")))
                  : [];
              await api(
                `/api/admin/quotes/${id}`,
                {
                  status,
                  version: quote.version ?? 0,
                  ...(status === "awaiting_customer"
                    ? {
                        lineItems: lines,
                        priceMinor: lines.reduce(
                          (sum, line) => sum + line.qty * line.unitMinor,
                          0,
                        ),
                        vatMinor: moneyInput(values.get("vat")),
                        validUntil: new Date(
                          String(values.get("expiry")),
                        ).toISOString(),
                      }
                    : {}),
                  note: String(values.get("note")),
                },
                "PATCH",
              );
              await load();
            } catch (failure) {
              setError(
                failure instanceof Error
                  ? failure.message
                  : "Quote update failed",
              );
            } finally {
              setBusy(false);
            }
          }}
        >
          <h2>Review & issue quotation</h2>
          <label>
            Action
            <Select
              value={status}
              onValueChange={setStatus}
              options={quoteActions}
            />
          </label>
          {status === "awaiting_customer" && (
            <div className="platform-form-grid">
              <label>
                Itemised charges (description | quantity | unit price in GBP)
                <ValidatedTextarea
                  className="input"
                  name="lines"
                  validate={(value) => {
                    try {
                      parseQuoteLines(value);
                    } catch (error) {
                      if (
                        error instanceof Error &&
                        error.message.startsWith("Include")
                      )
                        return error.message;
                      if (
                        error instanceof Error &&
                        error.message.includes("out of range")
                      )
                        return "Use a quantity from 1 to 100 and a unit price up to £1,000,000.";
                      return "Enter one charge per line, for example Collection | 1 | 120.00";
                    }
                  }}
                  placeholder={
                    "Collection | 1 | 120.00\nAccess supplement | 1 | 15.00"
                  }
                  required
                />
              </label>
              <label>
                Applicable VAT amount (£)
                <ValidatedInput
                  className="input"
                  type="number"
                  name="vat"
                  min="0"
                  step="0.01"
                  required
                />
              </label>
              <label>
                Quote expiry (your device local time)
                <ValidatedInput
                  className="input"
                  type="datetime-local"
                  name="expiry"
                  required
                />
              </label>
            </div>
          )}
          <label>
            Review / pricing notes
            <ValidatedTextarea
              className="input"
              name="note"
              maxLength={1000}
              required
            />
          </label>
          <button className="btn btn-primary" disabled={busy}>
            Save review
          </button>
          {error && (
            <p role="alert" className="field-error">
              {error}
            </p>
          )}
        </form>
      )}
    </div>
  );
}
