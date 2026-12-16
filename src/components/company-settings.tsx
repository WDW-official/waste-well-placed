"use client";
import { useEffect, useState } from "react";
import { api } from "@/lib/operations/client";
import { Select } from "./select";
import {
  companyDraft,
  examplePhone,
  fillCompanyBlanks,
  prepareCompanyDraft,
} from "@/lib/company-draft";
import {
  ValidatedInput,
  ValidatedTextarea,
} from "@/components/validated-field";
const labels = {
  phone: "Example support phone (replace before publishing)",
  legalName: "Registered business name",
  address: "Registered/business address",
  companyNumber: "Company number",
  carrierNumber: "Waste carrier registration",
  email: "Support email",
  cancellationPolicy: "Cancellation, rescheduling and refund policy",
  privacyText: "Privacy policy",
  termsText: "Terms",
};
function DraftPreview({ open = false }: { open?: boolean }) {
  return (
    <details open={open} className="platform-notice">
      <summary className="cursor-pointer font-semibold">
        View suggested company details and policies
      </summary>
      <dl className="mt-4 grid gap-4">
        {(Object.keys(companyDraft) as (keyof typeof companyDraft)[]).map(
          (key) => (
            <div key={key}>
              <dt className="font-semibold">{labels[key]}</dt>
              <dd className="whitespace-pre-line break-words">
                {companyDraft[key]}
              </dd>
            </div>
          ),
        )}
      </dl>
    </details>
  );
}

export function CompanySettings() {
  const [data, setData] = useState<{
      company: Record<string, unknown> | null;
      canEdit: boolean;
    } | null>(null),
    [values, setValues] = useState<Record<string, unknown>>({
      vatRegistered: false,
      vatRate: 0.2,
      pricesIncludeVat: false,
      approved: false,
    }),
    [message, setMessage] = useState(""),
    [busy, setBusy] = useState(false),
    [feedback, setFeedback] = useState("");
  useEffect(() => {
    void api<NonNullable<typeof data>>("/api/operations/company")
      .then((result) => {
        setData(result);
        setValues(prepareCompanyDraft(result.company));
      })
      .catch((error) => setMessage(error.message));
  }, []);
  if (!data)
    return (
      <section className="platform-card">
        <h2>Company details & approved policies</h2>
        {message ? (
          <p role="alert">
            {message} You can preview the suggestions below. Reload to retrieve
            saved settings before editing.
          </p>
        ) : (
          <p role="status">Loading saved settings…</p>
        )}
        <DraftPreview open={!!message} />
      </section>
    );
  return (
    <div className="platform-stack">
      <form
        className="platform-card platform-form"
        onSubmit={async (event) => {
          event.preventDefault();
          if (!data.canEdit) return;
          setFeedback("");
          setBusy(true);
          setMessage("");
          try {
            const body: Record<string, unknown> = {};
            for (const key of [
              "legalName",
              "address",
              "companyNumber",
              "vatNumber",
              "carrierNumber",
              "email",
              "phone",
              "cancellationPolicy",
              "privacyText",
              "termsText",
            ])
              body[key] = String(values[key] ?? "");
            Object.assign(body, {
              approved: !!values.approved,
              vatRegistered: !!values.vatRegistered,
              vatRate: Number(values.vatRate ?? 0.2),
              pricesIncludeVat: !!values.pricesIncludeVat,
            });
            await api("/api/operations/company", body);
            setMessage(
              body.approved
                ? "Company details and policies published."
                : "Company draft saved.",
            );
            setData({ ...data, company: body });
          } catch (error) {
            setMessage(
              error instanceof Error ? error.message : "Unable to save",
            );
          } finally {
            setBusy(false);
          }
        }}
      >
        <h2>Company details & approved policies</h2>
        {!data.canEdit && (
          <p role="status">
            Read-only preview. Only the owner can edit or save company settings.
          </p>
        )}
        {!data.company?.approved && (
          <p>Review your contact details and VAT settings before publishing.</p>
        )}
        {data.canEdit && (
          <div>
            <button
              type="button"
              className="btn btn-outline"
              disabled={busy}
              onClick={() => {
                const next = fillCompanyBlanks(values);
                const added = Object.keys(companyDraft).filter(
                  (key) => next[key] !== values[key],
                ).length;
                setValues(next);
                setFeedback(
                  added
                    ? "Filled " +
                        added +
                        " empty " +
                        (added === 1 ? "field" : "fields") +
                        ". Review before saving."
                    : "All suggested fields already contain text. Nothing was overwritten.",
                );
              }}
            >
              Fill empty fields
            </button>
            {feedback && <p role="status">{feedback}</p>}
          </div>
        )}
        <DraftPreview />
        {data.canEdit && !data.company?.approved && (
          <details className="platform-notice">
            <summary className="cursor-pointer font-semibold">
              Draft for owner review
            </summary>
            <p>
              Check the business details against{" "}
              <a
                className="underline"
                href="https://find-and-update.company-information.service.gov.uk/company/16745107"
                target="_blank"
                rel="noreferrer"
              >
                Companies House
              </a>{" "}
              and the{" "}
              <a
                className="underline"
                href="https://environment.data.gov.uk/public-register/waste-carriers-brokers/registration/CBDU604057"
                target="_blank"
                rel="noreferrer"
              >
                Environment Agency register
              </a>
              . Confirm your support email, UK phone number and VAT settings.
              The initial VAT selections are defaults.
            </p>
            <p>
              Before publishing, review cancellation and refund terms, data
              retention, overseas processing and the conditions for checking
              driver offence records. Saving a draft does not approve drivers.
            </p>
          </details>
        )}
        <div className="platform-form-grid">
          {[
            ["legalName", "Registered business name"],
            ["address", "Registered/business address"],
            ["companyNumber", "Company number"],
            ["vatNumber", "VAT number"],
            ["carrierNumber", "Waste carrier registration"],
            ["email", "Support email"],
            ["phone", "Support phone"],
          ].map(([key, label]) => (
            <label key={key}>
              {label}
              <ValidatedInput
                type={
                  key === "email" ? "email" : key === "phone" ? "tel" : "text"
                }
                className="input"
                disabled={!data.canEdit}
                required={key === "phone" && !!values.approved}
                value={String(values[key] ?? "")}
                onChange={(event) =>
                  setValues({ ...values, [key]: event.target.value })
                }
              />
              {key === "phone" && values.phone === examplePhone && (
                <small className="muted">
                  Example only. Replace this number with your UK support number
                  before publishing.
                </small>
              )}
            </label>
          ))}
        </div>
        {[
          ["vatRegistered", "VAT registered"],
          ["pricesIncludeVat", "Guide prices include VAT"],
          ["approved", "Publish approved details and policies"],
        ].map(([key, label]) => (
          <label key={key}>
            {label}
            <Select
              disabled={!data.canEdit}
              value={values[key] ? "true" : "false"}
              onValueChange={(value) =>
                setValues({ ...values, [key]: value === "true" })
              }
              options={[
                { value: "false", label: "No" },
                { value: "true", label: "Yes" },
              ]}
            />
          </label>
        ))}
        <label>
          VAT rate (0.2 means 20%)
          <ValidatedInput
            className="input"
            type="number"
            min="0"
            max="1"
            step="0.01"
            disabled={!data.canEdit}
            value={Number(values.vatRate ?? 0.2)}
            onChange={(event) =>
              setValues({ ...values, vatRate: Number(event.target.value) })
            }
          />
        </label>
        {[
          [
            "cancellationPolicy",
            "Cancellation, rescheduling and refund policy",
          ],
          ["privacyText", "Approved privacy policy"],
          ["termsText", "Approved terms"],
        ].map(([key, label]) => (
          <label key={key}>
            {label}
            <ValidatedTextarea
              className="input min-h-40"
              disabled={!data.canEdit}
              value={String(values[key] ?? "")}
              onChange={(event) =>
                setValues({ ...values, [key]: event.target.value })
              }
            />
          </label>
        ))}
        {data.canEdit && (
          <button className="btn btn-primary" disabled={busy}>
            {busy ? "Saving…" : "Save company settings"}
          </button>
        )}
        {message && <p role="status">{message}</p>}
      </form>
    </div>
  );
}
