"use client";
import { BackLink } from "@/components/back-link";
import {
  ValidatedInput,
  ValidatedTextarea,
} from "@/components/validated-field";
import {
  ArrowLeft,
  Bell,
  House,
  RefreshCw,
  Truck,
  UserRound,
  Wallet,
} from "lucide-react";
import {
  Countdown,
  Earnings,
  londonDay,
  DriverPushToggle,
} from "./driver-overview";
import { LogoutButton } from "./logout-button";
import { canStartCollection } from "@/lib/operations/policy";
import { toast } from "sonner";
import { useEffect, useState, useCallback, useRef } from "react";
import Link from "next/link";
import { api, localDate } from "@/lib/operations/client";
import { Select } from "@/components/select";
import { PrivateFileInput } from "@/components/private-file-input";
import { gbp } from "@/lib/utils";
type Job = {
  assignment: {
    _id: string;
    status: string;
    version: number;
    offerMinor: number;
    expiresAt?: string;
  };
  booking: {
    reference: string;
    status: string;
    address?: {
      line1?: string;
      city?: string;
      postcode?: string;
      notes?: string;
    };
    scheduledAt?: string;
    contact?: { phone?: string; name?: string };
    photos?: { secureUrl: string }[];
    expectedWeightKg?: number;
    expectedVolumeM3?: number;
    wasteType?: string;
  };
  facility?: { name: string; address?: string; postcode?: string };
  evidence?: {
    beforeAssetIds: string[];
    afterAssetIds: string[];
    receiptAssetId?: string;
    receiptNumber?: string;
    wasteDescription?: string;
    ewcCode?: string;
    weightKg?: number;
    deliveredAt?: string;
    verificationNote?: string;
  };
};
export type Workspace = {
  profile: {
    status: string;
    online: boolean;
    reviewNotes?: string;
    legalName?: string;
    vehicleRegistration?: string;
    vehicleMakeModel?: string;
    availableUntilAt?: string;
    coveragePrefixes: string[];
    licenceExpiresAt?: string;
    insuranceExpiresAt?: string;
    motExpiresAt?: string;
    carrierExpiresAt?: string;
  } | null;
  eligible: boolean;
  paused: boolean;
  reasons: string[];
  pushKey?: string;
  jobs: Job[];
  payouts: {
    _id: string;
    reference?: string;
    collectionAt?: string;
    completed: boolean;
    holdReason?: string;
    offeredMinor: number;
    status: string;
    adjustments: { amountMinor: number; reason: string }[];
    paidAt?: string;
    scheduledAt?: string;
    transferReference?: string;
  }[];
  issues: {
    _id: string;
    kind: string;
    note: string;
    status: string;
    resolution?: string;
    createdAt: string;
  }[];
  notifications: {
    _id: string;
    subject: string;
    message: string;
    createdAt: string;
  }[];
};
const tabs = [
  ["Home", House],
  ["Jobs", Truck],
  ["Earnings", Wallet],
  ["Alerts", Bell],
  ["Profile", UserRound],
] as const;
export function DriverWorkspace() {
  const [data, setData] = useState<Workspace | null>(null);
  const [tab, setTab] = useState("Home");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const sequence = useRef(0);
  const load = useCallback(async () => {
    const id = ++sequence.current;
    try {
      const result = await api<Workspace>("/api/driver/jobs");
      if (id === sequence.current) {
        setData(result);
        setError("");
      }
    } catch (e) {
      if (id === sequence.current) setError((e as Error).message);
    }
  }, []);
  useEffect(() => {
    const update = () => {
      if (!document.hidden) void load();
    };
    update();
    const timer = setInterval(update, 30000);
    document.addEventListener("visibilitychange", update);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", update);
    };
  }, [load]);
  const profile = data?.profile;
  const deadline =
    data?.jobs.find((j) => j.assignment.status === "offered")?.assignment
      .expiresAt ?? (profile?.online ? profile.availableUntilAt : undefined);
  useEffect(() => {
    if (!deadline) return;
    const timer = setTimeout(
      () => void load(),
      Math.max(1000, Date.parse(deadline) - Date.now() + 200),
    );
    return () => clearTimeout(timer);
  }, [deadline, load]);
  if (!data)
    return (
      <div className="driver-desk">
        <p role="status">{error || "Loading your workspace…"}</p>
        {error && (
          <button className="btn btn-outline" onClick={load}>
            Retry
          </button>
        )}
      </div>
    );
  const today = londonDay(Date.now());
  const active = data.jobs.filter((j) => j.assignment.status !== "offered");
  const finished = data.payouts.filter((row) => row.completed);
  function open(name: string) {
    setTab(name);
    window.scrollTo(0, 0);
  }
  return (
    <div className="driver-desk platform-stack platform-shell">
      <header className="flex items-center justify-between gap-3">
        {tab === "Home" ? (
          <BackLink href="/" label="Website" compact />
        ) : (
          <button
            type="button"
            className="page-back page-back-icon"
            aria-label="Back to driver home"
            onClick={() => open("Home")}
          >
            <ArrowLeft size={19} aria-hidden />
          </button>
        )}
        <div className="flex-1 min-w-0">
          <span className="eyebrow">Waste Well Placed · Driver</span>
          <h1>
            {tab === "Home"
              ? "Hello, " + (profile?.legalName?.split(" ")[0] || "driver")
              : tab}
          </h1>
        </div>
        <button
          aria-label="Refresh workspace"
          onClick={load}
          className="btn btn-outline"
        >
          <RefreshCw size={18} />
        </button>
      </header>
      {error && (
        <p role="alert" className="field-error">
          {error}
        </p>
      )}
      {data.paused && (
        <div className="platform-notice">
          <strong>Your assignment is paused.</strong> Contact operations before
          continuing. <Link href="/contact">Get help</Link>
        </div>
      )}
      {tab === "Home" && (
        <>
          <section className="driver-hero">
            <h2>
              {!data.eligible
                ? "Profile needs review"
                : active.length
                  ? "On assignment"
                  : data.jobs.length
                    ? "New offer"
                    : profile?.online
                      ? "Online"
                      : "Offline"}
            </h2>
            {profile?.online && profile.availableUntilAt && (
              <p>
                Until {localDate(profile.availableUntilAt)} ·{" "}
                <Countdown until={profile.availableUntilAt} />
              </p>
            )}
            {data.eligible && !data.jobs.length && (
              <button
                className="btn btn-primary mt-3"
                disabled={busy}
                onClick={async () => {
                  setBusy(true);
                  try {
                    await api(
                      "/api/driver/availability",
                      {
                        online: !profile?.online,
                        until: new Date(Date.now() + 8 * 3600000).toISOString(),
                      },
                      "PATCH",
                    );
                    await load();
                  } catch (e) {
                    setError((e as Error).message);
                  } finally {
                    setBusy(false);
                  }
                }}
              >
                {profile?.online ? "Go offline" : "Go online for 8 hours"}
              </button>
            )}
            {!data.eligible && (
              <>
                <p>
                  {profile?.status.replaceAll("_", " ") || "Application needed"}{" "}
                  ·{" "}
                  {profile?.reviewNotes ||
                    "Check your application to see what is needed."}
                </p>
                {data.reasons.map((reason) => (
                  <p key={reason}>{reason}</p>
                ))}
                <Link className="btn btn-primary mt-3" href="/driver/apply">
                  View application
                </Link>
              </>
            )}
            <div className="driver-numbers">
              {[
                [
                  "Today",
                  active.filter(
                    (j) =>
                      j.booking.scheduledAt &&
                      londonDay(j.booking.scheduledAt) === today,
                  ).length,
                ],
                [
                  "Upcoming",
                  active.filter(
                    (j) =>
                      j.booking.scheduledAt &&
                      londonDay(j.booking.scheduledAt) > today,
                  ).length,
                ],
                ["Completed", finished.length],
              ].map(([label, n]) => (
                <div key={label}>
                  {label}
                  <strong>{n}</strong>
                </div>
              ))}
            </div>
          </section>
          <section className="platform-card">
            <h2>Next collection</h2>
            {data.jobs.map((j) => (
              <div key={j.assignment._id}>
                <p>
                  {j.booking.reference} · {localDate(j.booking.scheduledAt)}
                </p>
                <p>
                  {j.booking.address?.postcode} · {gbp(j.assignment.offerMinor)}
                </p>
                {j.assignment.status === "offered" &&
                  j.assignment.expiresAt && (
                    <Countdown until={j.assignment.expiresAt} />
                  )}
                <button
                  className="btn btn-primary mt-3 block"
                  onClick={() => open("Jobs")}
                >
                  {j.assignment.status === "offered"
                    ? "Review offer"
                    : "Continue collection"}
                </button>
              </div>
            ))}
            {!data.jobs.length && (
              <p>
                {data.paused
                  ? "Waiting for operations."
                  : profile?.online
                    ? "Waiting for a suitable offer."
                    : "No upcoming jobs."}
              </p>
            )}
          </section>
          <button
            className="platform-card text-left"
            onClick={() => open("Alerts")}
          >
            <span className="eyebrow">Latest update</span>
            <h3>{data.notifications[0]?.subject ?? "No updates yet"}</h3>
          </button>
        </>
      )}
      <div hidden={tab !== "Jobs"}>
        {!data.jobs.length && (
          <p className="platform-card">
            {data.paused
              ? "Assignment paused."
              : "No current offers or active collections."}
          </p>
        )}
        {data.jobs.map((job) => (
          <DriverJob
            key={job.assignment._id + job.booking.status}
            job={job}
            refresh={load}
          />
        ))}
        <section className="platform-card mt-4">
          <h2>Completed collections</h2>
          {!finished.length && <p>No completed jobs yet.</p>}
          {finished.map((row) => (
            <p key={row._id}>
              {row.reference} · {localDate(row.collectionAt)}
            </p>
          ))}
        </section>
      </div>
      {tab === "Earnings" && <Earnings data={data} refresh={load} />}
      {tab === "Alerts" && (
        <>
          <section className="platform-card">
            <h2>Reported issues</h2>
            {!data.issues.length && <p>No issues reported.</p>}
            {data.issues.map((i) => (
              <article key={i._id} className="driver-detail">
                <strong>
                  {i.kind.replaceAll("_", " ")} · {i.status}
                </strong>
                <p>{i.note}</p>
                <p>{i.resolution}</p>
                <small>{localDate(i.createdAt)}</small>
              </article>
            ))}
          </section>
          <section className="platform-card">
            <h2>Updates</h2>
            {data.pushKey && <DriverPushToggle publicKey={data.pushKey} />}
            {!data.notifications.length && <p>No updates yet.</p>}
            {data.notifications.map((n) => (
              <article key={n._id} className="driver-detail">
                <strong>{n.subject}</strong>
                <p>{n.message}</p>
                <small>{localDate(n.createdAt)}</small>
              </article>
            ))}
          </section>
        </>
      )}
      {tab === "Profile" && (
        <section className="platform-card platform-stack">
          <h2>{profile?.legalName}</h2>
          <p>
            {profile?.status.replaceAll("_", " ")} · {profile?.vehicleMakeModel}{" "}
            {profile?.vehicleRegistration}
          </p>
          <p>Coverage · {profile?.coveragePrefixes.join(", ") || "Not set"}</p>
          {profile &&
            [
              ["Licence", profile.licenceExpiresAt],
              ["Insurance", profile.insuranceExpiresAt],
              ["MOT", profile.motExpiresAt],
              ["Carrier authorisation", profile.carrierExpiresAt],
            ].map(([label, date]) => (
              <div className="driver-detail" key={label}>
                {label} · {date ? date.slice(0, 10) : "Not supplied"}{" "}
                {date && Date.parse(date) < Date.now() + 30 * 86400000 && (
                  <strong className="field-error">
                    {Date.parse(date) <= Date.now() ? "Expired" : "Due soon"}
                  </strong>
                )}
              </div>
            ))}
          <Link href="/driver/apply" className="btn btn-primary">
            Application and renewals
          </Link>
          <LogoutButton />
        </section>
      )}
      <nav className="driver-tabs" aria-label="Driver workspace">
        {tabs.map(([name, Icon]) => (
          <button
            key={name}
            aria-current={tab === name ? "page" : undefined}
            onClick={() => open(name)}
          >
            <Icon size={21} />
            {name}
          </button>
        ))}
      </nav>
    </div>
  );
}
function DriverJob({
  job,
  refresh,
}: {
  job: Job;
  refresh: () => Promise<void>;
}) {
  const [before, setBefore] = useState(job.evidence?.beforeAssetIds ?? []);
  const [after, setAfter] = useState(job.evidence?.afterAssetIds ?? []);
  const [receipt, setReceipt] = useState(
    job.evidence?.receiptAssetId ? [job.evidence.receiptAssetId] : [],
  );
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const transitions: Record<string, string> = {
    assigned: "en_route",
    en_route: "arrived",
    arrived: "collected",
    collected: "at_facility",
    at_facility: "evidence_submitted",
  };
  const formRef = useRef<HTMLFormElement>(null);
  const version = useRef(job.assignment.version);
  const locked = useRef(false);
  const [dirty, setDirty] = useState(0);
  const [saved, setSaved] = useState(0);
  const [declining, setDeclining] = useState(false);
  const [reason, setReason] = useState("Unavailable");
  const changed = () => setDirty((n) => n + 1);
  const act = useCallback(
    async (body: { action: string; [key: string]: unknown }) => {
      if (locked.current) return;
      const form = formRef.current;
      const needsSave =
        body.action === "evidence" || body.action === "milestone";
      if (needsSave && form?.querySelector('input[type="file"]:disabled')) {
        setError("Wait for the uploads to finish.");
        return;
      }
      locked.current = true;
      setBusy(true);
      setError("");
      try {
        const endpoint = "/api/driver/jobs/" + job.assignment._id;
        if (
          needsSave &&
          form &&
          (dirty !== saved || body.action === "evidence")
        ) {
          const values = new FormData(form);
          const result = await api<{ version: number }>(endpoint, {
            action: "evidence",
            version: version.current,
            beforeAssetIds: before,
            afterAssetIds: after,
            receiptAssetId: receipt[0],
            receiptNumber: values.get("receiptNumber"),
            wasteDescription: values.get("wasteDescription"),
            ewcCode: values.get("ewcCode"),
            weightKg: values.get("weightKg")
              ? Number(values.get("weightKg"))
              : undefined,
            deliveredAt: values.get("deliveredAt")
              ? new Date(String(values.get("deliveredAt"))).toISOString()
              : undefined,
          });
          version.current = result.version;
          setSaved(dirty);
        }
        if (body.action !== "evidence") {
          await api(endpoint, { ...body, version: version.current });
          if (body.action === "issue") {
            toast.success("Issue sent. Follow it in Alerts.");
            setIssueNote("");
          }
          await refresh();
        }
      } catch (e) {
        setError((e as Error).message);
      } finally {
        locked.current = false;
        setBusy(false);
      }
    },
    [after, before, receipt, dirty, saved, job.assignment._id, refresh],
  );
  useEffect(() => {
    if (!dirty || dirty === saved || busy || error) return;
    const timeout = setTimeout(() => void act({ action: "evidence" }), 1000);
    return () => clearTimeout(timeout);
  }, [dirty, saved, busy, error, act]);
  const [issueKind, setIssueKind] = useState("other");
  const [issueNote, setIssueNote] = useState("");
  const next = transitions[job.booking.status];
  const startBlocked =
    next === "en_route" && !canStartCollection(job.booking.scheduledAt);
  const facilityAddress = [job.facility?.address, job.facility?.postcode]
    .filter(Boolean)
    .join(" ");
  const travel = (query: string) =>
    "https://www.google.com/maps/dir/?api=1&travelmode=driving&destination=" +
    encodeURIComponent(query);
  const delivery = job.evidence?.deliveredAt
    ? new Date(job.evidence.deliveredAt)
    : null;
  const steps = [
    "assigned",
    "en_route",
    "arrived",
    "collected",
    "at_facility",
    "evidence_submitted",
  ];
  return (
    <article className="platform-card mt-4">
      <div className="platform-card-heading">
        <div>
          <span className="platform-badge">
            {job.assignment.status.replaceAll("_", " ")}
          </span>
          <h3>{job.booking.reference}</h3>
        </div>
        <strong>{gbp(job.assignment.offerMinor)} offered</strong>
      </div>
      <p>{localDate(job.booking.scheduledAt)}</p>
      <p>
        {[
          job.booking.address?.line1,
          job.booking.address?.city,
          job.booking.address?.postcode,
        ]
          .filter(Boolean)
          .join(", ")}
      </p>
      <p>
        {[
          job.booking.expectedVolumeM3 && job.booking.expectedVolumeM3 + " m³",
          job.booking.expectedWeightKg && job.booking.expectedWeightKg + " kg",
          job.booking.wasteType,
        ]
          .filter(Boolean)
          .join(" · ")}
      </p>
      <p>Receiving facility: {job.facility?.name ?? "Contact operations"}</p>
      {job.assignment.status === "offered" ? (
        <>
          {job.assignment.expiresAt && (
            <Countdown until={job.assignment.expiresAt} />
          )}
          <p>
            Respond before {localDate(job.assignment.expiresAt)}. Full contact
            details are shown after acceptance.
          </p>
          {job.booking.address?.postcode && (
            <a
              className="underline"
              target="_blank"
              rel="noreferrer"
              href={travel(job.booking.address.postcode + ", UK")}
            >
              Estimate distance and travel time to the postcode district
            </a>
          )}
          <div className="platform-actions">
            <button
              className="btn btn-primary"
              disabled={busy}
              onClick={() => void act({ action: "accept" })}
            >
              Accept offer
            </button>
            <button
              className="btn btn-outline"
              disabled={busy}
              onClick={() => setDeclining(!declining)}
            >
              {declining ? "Cancel decline" : "Decline"}
            </button>
          </div>
          {declining && (
            <div className="platform-form">
              <Select
                aria-label="Reason for declining"
                value={reason}
                options={[
                  "Unavailable",
                  "Too far away",
                  "Vehicle unsuitable",
                  "Pay unsuitable",
                  "Other commitments",
                ].map((value) => ({ value, label: value }))}
                onValueChange={setReason}
              />
              <button
                disabled={busy}
                className="btn btn-outline"
                onClick={() => void act({ action: "decline", note: reason })}
              >
                Confirm decline
              </button>
            </div>
          )}
        </>
      ) : (
        <>
          <ol className="platform-progress">
            {steps.map((step, index) => (
              <li
                key={step}
                aria-current={job.booking.status === step ? "step" : undefined}
              >
                {index < steps.indexOf(job.booking.status) ? "✓ " : ""}
                {step.replaceAll("_", " ")}
              </li>
            ))}
          </ol>
          <p className="platform-notice">
            {
              (
                {
                  assigned: startBlocked
                    ? "Travel opens one hour before collection."
                    : "Check the pickup address before starting.",
                  en_route: "Mark arrival when you reach the customer.",
                  arrived: "Take separate before and after photos at pickup.",
                  collected: "Deliver the waste to the assigned facility.",
                  at_facility:
                    "Add the receipt, number, waste description and delivery time before submitting.",
                  evidence_submitted: "Awaiting verification by operations.",
                } as Record<string, string>
              )[job.booking.status]
            }
          </p>
          <div className="platform-actions">
            {facilityAddress && (
              <a
                className="btn btn-outline"
                href={travel(facilityAddress)}
                target="_blank"
                rel="noreferrer"
              >
                Directions to facility
              </a>
            )}
            {job.booking.contact?.phone && (
              <a
                className="btn btn-outline"
                href={`tel:${job.booking.contact.phone}`}
              >
                Call customer
              </a>
            )}
            <a
              className="btn btn-outline"
              target="_blank"
              rel="noreferrer"
              href={travel(
                [job.booking.address?.line1, job.booking.address?.postcode]
                  .filter(Boolean)
                  .join(" "),
              )}
            >
              Pickup directions
            </a>
          </div>
          {job.booking.address?.notes && (
            <p>Access: {job.booking.address.notes}</p>
          )}
          {!!job.booking.photos?.length && (
            <div className="platform-photos">
              {job.booking.photos.map((photo) => (
                <a
                  key={photo.secureUrl}
                  href={photo.secureUrl}
                  target="_blank"
                  rel="noreferrer"
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={photo.secureUrl} alt="Customer waste" />
                </a>
              ))}
            </div>
          )}
          {job.evidence?.verificationNote && (
            <p className="platform-notice">{job.evidence.verificationNote}</p>
          )}
          {job.assignment.status !== "evidence_submitted" && (
            <>
              <h3 className="mt-6">Pickup & facility evidence</h3>
              <form
                ref={formRef}
                className="platform-form"
                onChange={(e) => {
                  if (!e.target.matches('input[type="file"]')) {
                    setError("");
                    changed();
                  }
                }}
                onSubmit={(e) => {
                  e.preventDefault();
                  void act({ action: "evidence" });
                }}
              >
                <PrivateFileInput
                  label="Before pickup photos"
                  purpose="evidence"
                  multiple
                  value={before}
                  uploadType="photo"
                  onChange={(ids) => {
                    setBefore(ids);
                    setError("");
                    changed();
                  }}
                />
                <PrivateFileInput
                  label="After pickup photos"
                  purpose="evidence"
                  multiple
                  value={after}
                  uploadType="photo"
                  onChange={(ids) => {
                    setAfter(ids);
                    setError("");
                    changed();
                  }}
                />
                <PrivateFileInput
                  label="Facility receipt / weighbridge ticket"
                  purpose="evidence"
                  value={receipt}
                  uploadType="document"
                  onChange={(ids) => {
                    setReceipt(ids);
                    setError("");
                    changed();
                  }}
                />
                <div className="platform-form-grid">
                  <label>
                    Receipt number
                    <ValidatedInput
                      className="input"
                      name="receiptNumber"
                      defaultValue={job.evidence?.receiptNumber}
                    />
                  </label>
                  <label>
                    Waste description
                    <ValidatedInput
                      className="input"
                      name="wasteDescription"
                      defaultValue={job.evidence?.wasteDescription}
                    />
                  </label>
                  <label>
                    EWC code
                    <ValidatedInput
                      className="input"
                      name="ewcCode"
                      defaultValue={job.evidence?.ewcCode}
                    />
                  </label>
                  <label>
                    Actual weight (kg)
                    <ValidatedInput
                      className="input"
                      type="number"
                      min="0"
                      step="any"
                      name="weightKg"
                      defaultValue={job.evidence?.weightKg}
                    />
                  </label>
                  <label>
                    Facility delivery time (your device local time)
                    <ValidatedInput
                      className="input"
                      type="datetime-local"
                      name="deliveredAt"
                      step="any"
                      defaultValue={
                        delivery
                          ? new Date(
                              delivery.getTime() -
                                delivery.getTimezoneOffset() * 60000,
                            )
                              .toISOString()
                              .slice(0, 23)
                          : undefined
                      }
                    />
                  </label>
                </div>
                <p role="status">
                  {busy
                    ? "Saving…"
                    : saved === dirty && saved
                      ? "Evidence saved"
                      : dirty !== saved
                        ? "Unsaved changes"
                        : ""}
                </p>
                <button className="btn btn-outline" disabled={busy}>
                  Save evidence
                </button>
              </form>
              {next && (
                <button
                  className="btn btn-primary mt-4"
                  disabled={busy || startBlocked}
                  onClick={() =>
                    void act({
                      action: "milestone",
                      status: next,
                      note: "Driver milestone update",
                    })
                  }
                >
                  Mark {next.replaceAll("_", " ")}
                </button>
              )}
            </>
          )}
          <form
            className="platform-form mt-6"
            onSubmit={(event) => {
              event.preventDefault();
              void act({ action: "issue", kind: issueKind, note: issueNote });
            }}
          >
            <h3>Report an issue</h3>
            <Select
              aria-label="Issue type"
              value={issueKind}
              onValueChange={setIssueKind}
              options={[
                { value: "delay", label: "Delay" },
                { value: "access", label: "Access problem" },
                { value: "extra_waste", label: "Extra waste / changed scope" },
                {
                  value: "restricted_waste",
                  label: "Restricted or unexpected materials",
                },
                { value: "vehicle", label: "Vehicle problem" },
                { value: "other", label: "Other issue" },
              ]}
            />
            <ValidatedTextarea
              className="input"
              aria-label="Describe the issue"
              required
              minLength={5}
              maxLength={2000}
              value={issueNote}
              onChange={(event) => setIssueNote(event.target.value)}
            />
            <p>
              Extra or restricted waste pauses collection until operations
              resolves the exception. Do not promise additional charges without
              customer agreement.
            </p>
            <button className="btn btn-outline" disabled={busy}>
              Send issue to operations
            </button>
          </form>
        </>
      )}
      {error && (
        <p role="alert" className="field-error mt-3">
          {error}
        </p>
      )}
    </article>
  );
}
