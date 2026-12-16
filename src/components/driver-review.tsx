"use client";
import { RecordHeader, RecordFacts, contactLink } from "./admin-detail";
import { ValidatedTextarea } from "@/components/validated-field";
import { AdminSkeleton } from "./admin-skeleton";
import { useEffect, useState } from "react";
import { api, localDate } from "@/lib/operations/client";
import { CompanyVehicleForm } from "./company-vehicle-form";
import {
  policyBlocker,
  reviewOptions,
  reviewChecks,
} from "@/lib/operations/driver-review";
import { Select } from "@/components/select";
type Application = {
  _id: string;
  userId: string;
  version: number;
  status: string;
  legalName?: string;
  dateOfBirth?: string;
  postcode?: string;
  phone?: string;
  basedIn?: string;
  hasFullUkLicence?: boolean;
  ownsVan?: boolean;
  vanSize?: string;
  points?: number;
  disqualified?: boolean;
  endorsements?: string;
  licenceCategories: string[];
  licenceExpiresAt?: string;
  insuranceExpiresAt?: string;
  carrierExpiresAt?: string;
  motExpiresAt?: string;
  carrierReference?: string;
  carrierRelationship?: string;
  vehicleMakeModel?: string;
  vehicleRegistration?: string;
  vehicleClass?: string;
  capacityKg?: number;
  capacityM3?: number;
  maximumWeightKg?: number;
  coveragePrefixes: string[];
  wasteTypes: string[];
  checks?: Record<string, boolean>;
  documents: { kind: string; assetId: string; expiresAt?: string }[];
  reviewNotes?: string;
};
function yesNo(value?: boolean) {
  return value == null ? "Not recorded" : value ? "Yes" : "No";
}
function expiry(value?: string) {
  return value ? localDate(value) : undefined;
}
export function DriverReview({ id }: { id: string }) {
  const [data, setData] = useState<{
    application: Application;
    blockers: string[];
    live: boolean;
    account: { name: string; email: string; driverPasswordPending?: boolean };
    drivingCheck?: { licenceLastEight: string; dvlaCheckCode: string };
  } | null>(null);
  const [checks, setChecks] = useState<Record<string, boolean>>({});
  const [status, setStatus] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  async function load(identity = false, preserveReview = false) {
    try {
      const result = await api<NonNullable<typeof data>>(
        `/api/admin/drivers/${id}${identity ? "?identity=1" : ""}`,
      );
      setData(result);
      if (
        (!identity && !preserveReview) ||
        result.application.version !== data?.application.version
      ) {
        setChecks(result.application.checks ?? {});
        setStatus("");
      }
    } catch (failure) {
      setError(
        failure instanceof Error
          ? failure.message
          : "Unable to load application",
      );
    }
  }
  useEffect(() => {
    void load(); // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);
  if (!data)
    return error ? (
      <p role="alert">{error}</p>
    ) : (
      <AdminSkeleton variant="details" label="Loading application" />
    );
  const app = data.application;
  const pending = reviewChecks.filter((key) => !checks[key]);
  const disabled =
    busy ||
    !status ||
    (status === "active" && (pending.length > 0 || data.blockers.length > 0)) ||
    (data.live && app.status === "active" && status === "more_information");
  return (
    <div className="platform-stack admin-detail">
      <RecordHeader
        kind="driver"
        title={app.legalName ?? data.account.name}
        status={app.status}
        items={[
          ["Email", contactLink(data.account.email, "mailto")],
          ["Phone", contactLink(app.phone, "tel")],
          ["Location", [app.basedIn, app.postcode].filter(Boolean).join(", ")],
        ]}
      >
        {app.reviewNotes && (
          <p className="platform-notice">Last review · {app.reviewNotes}</p>
        )}
      </RecordHeader>
      <div className="driver-review-panels">
        <section className="platform-card">
          <h2>Driving entitlement</h2>
          <RecordFacts
            items={[
              ["Full UK licence", yesNo(app.hasFullUkLicence)],
              ["Date of birth", app.dateOfBirth?.slice(0, 10)],
              ["Categories", app.licenceCategories.join(", ")],
              ["Points", app.points],
              ["Disqualified", yesNo(app.disqualified)],
              ["Endorsements", app.endorsements],
              ["Licence expiry", expiry(app.licenceExpiresAt)],
            ]}
          />
          <button
            className="btn btn-outline mt-3"
            onClick={() => void load(true)}
          >
            Reveal consented check credentials
          </button>
          {data.drivingCheck && (
            <p className="platform-notice">
              Last eight: {data.drivingCheck.licenceLastEight}
              <br />
              DVLA code: {data.drivingCheck.dvlaCheckCode}
            </p>
          )}
        </section>
        <section className="platform-card">
          <h2>Vehicle & insurance</h2>
          <RecordFacts
            items={[
              [
                "Vehicle",
                app.ownsVan == null
                  ? undefined
                  : app.ownsVan
                    ? "Own van"
                    : "Company vehicle required",
              ],
              ["Registration", app.vehicleRegistration],
              ["Make and model", app.vehicleMakeModel],
              ["Vehicle class", app.vehicleClass],
              ["Van size", app.vanSize],
              [
                "Capacity",
                [
                  app.capacityKg != null && app.capacityKg + " kg",
                  app.capacityM3 != null && app.capacityM3 + " m³",
                ]
                  .filter(Boolean)
                  .join(" / "),
              ],
              [
                "Maximum weight",
                app.maximumWeightKg != null
                  ? app.maximumWeightKg + " kg"
                  : undefined,
              ],
              ["Insurance expiry", expiry(app.insuranceExpiresAt)],
              ["MOT expiry", expiry(app.motExpiresAt)],
            ]}
          />
        </section>
        <section className="platform-card">
          <h2>Waste authorisation</h2>
          <RecordFacts
            items={[
              ["Carrier reference", app.carrierReference],
              ["Relationship", app.carrierRelationship],
              ["Recheck", expiry(app.carrierExpiresAt)],
              ["Waste types", app.wasteTypes.join(", ")],
              ["Coverage", app.coveragePrefixes.join(", ")],
            ]}
          />
        </section>
        <section className="platform-card">
          <h2>Private application documents</h2>
          {!app.documents.length && <p>No documents uploaded.</p>}
          <div className="platform-document-grid">
            {app.documents.map((document) => (
              <a
                className="platform-document"
                key={document.assetId}
                href={`/api/assets/${document.assetId}`}
                target="_blank"
                rel="noreferrer"
              >
                {document.kind.replaceAll("_", " ")} ↗
              </a>
            ))}
          </div>
        </section>
      </div>
      {app.ownsVan === false &&
        [
          "submitted",
          "driving_review",
          "compliance_review",
          "vehicle_review",
          "expired",
        ].includes(app.status) && (
          <CompanyVehicleForm
            id={id}
            version={app.version}
            onSaved={() => load()}
          />
        )}
      {app.status === "draft" ? (
        <p className="platform-notice">
          Awaiting submission. Review begins when the driver submits the
          application.
        </p>
      ) : (
        <form
          key={app.version}
          className="platform-card platform-form"
          onSubmit={async (event) => {
            event.preventDefault();
            if (disabled) return;
            setNotice("");
            setBusy(true);
            setError("");
            const form = new FormData(event.currentTarget);
            try {
              await api(
                `/api/admin/drivers/${id}`,
                {
                  status,
                  version: app.version,
                  note: String(form.get("note")),
                  checks: Object.fromEntries(
                    reviewChecks.map((key) => [key, !!checks[key]]),
                  ),
                },
                "PATCH",
              );
              setNotice(
                status === "active" && data.account.driverPasswordPending
                  ? "Approved. A password setup email has been queued."
                  : "Decision saved. The driver update has been queued.",
              );
              await load();
            } catch (failure) {
              setError(
                failure instanceof Error ? failure.message : "Review failed",
              );
            } finally {
              setBusy(false);
            }
          }}
        >
          <h2>Driver approval</h2>
          {notice && (
            <p role="status" className="platform-notice">
              {notice}
            </p>
          )}
          {data.live && (
            <p className="field-error">
              Live assignment in progress. Suspension will pause work and alert
              dispatch.
            </p>
          )}
          <strong>{6 - pending.length} of 6 checks complete</strong>
          {!!data.blockers.length && (
            <div className="platform-notice">
              <strong>Before approval</strong>
              <ul className="list-disc pl-5">
                {data.blockers.map((issue) => (
                  <li key={issue}>{issue}</li>
                ))}
              </ul>
              {data.blockers.includes(policyBlocker) && (
                <div className="mt-3 flex flex-wrap gap-2">
                  <a
                    href="/admin/operations-settings"
                    className="btn btn-primary"
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    Open operational policy{" "}
                    <span className="sr-only">(new tab)</span>
                  </a>
                  <button
                    className="btn btn-outline"
                    type="button"
                    disabled={busy}
                    onClick={async () => {
                      setBusy(true);
                      setError("");
                      await load(false, true);
                      setBusy(false);
                    }}
                  >
                    Check again
                  </button>
                </div>
              )}
            </div>
          )}
          {app.status === "more_information" && (
            <p>
              Waiting for the driver to resubmit. Requesting changes again sends
              a fresh update.
            </p>
          )}
          {data.account.driverPasswordPending && (
            <p className="platform-notice">
              {app.status === "active"
                ? "Approved. Waiting for the driver to set their password."
                : "Approval sends this applicant a single-use link to set their password."}
            </p>
          )}
          <p>
            Check the original documents and appropriate registers before
            confirming each check. No driver can approve themselves.
          </p>
          {reviewChecks.map((key) => (
            <label className="platform-checkbox" key={key}>
              <input
                type="checkbox"
                checked={!!checks[key]}
                onChange={(event) =>
                  setChecks({ ...checks, [key]: event.target.checked })
                }
              />
              {key} checked and accepted
            </label>
          ))}
          <label>
            Decision
            <Select
              value={status}
              onValueChange={setStatus}
              aria-label="Decision"
              placeholder="Choose a decision"
              options={reviewOptions(app.status).map((value) => ({
                value,
                label:
                  value === "active"
                    ? "Approve and activate"
                    : value.replaceAll("_", " "),
              }))}
            />
          </label>
          <label>
            Message to driver (included in their update)
            <ValidatedTextarea
              className="input"
              name="note"
              minLength={5}
              required
              maxLength={2000}
            />
          </label>
          <button className="btn btn-primary" disabled={disabled}>
            {busy
              ? "Saving…"
              : status === "active"
                ? "Approve and activate"
                : "Record review"}
          </button>
          {error && (
            <p className="field-error" role="alert">
              {error}
            </p>
          )}
        </form>
      )}
    </div>
  );
}
