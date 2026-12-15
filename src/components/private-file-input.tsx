"use client";
import { CheckCircle2, Upload } from "lucide-react";
import { useId, useState } from "react";
import { uploadPrivate } from "@/lib/operations/client";
export function PrivateFileInput({
  label,
  uploadType,
  purpose,
  value,
  onChange,
  multiple = false,
  required = false,
}: {
  label: string;
  uploadType?: "photo" | "document";
  purpose: string;
  value: string[];
  onChange: (ids: string[]) => void;
  multiple?: boolean;
  required?: boolean;
}) {
  const id = useId();
  const [touched, setTouched] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const missing = required && !value.length;
  const message =
    error ||
    (missing && touched && !busy
      ? uploadType
        ? `Upload your ${uploadType} to continue.`
        : `Upload ${label} evidence to continue.`
      : "");
  return (
    <div className="platform-upload">
      <label className={uploadType ? "driver-upload" : "label"}>
        {label}
        {uploadType && (
          <span className="driver-upload-box" aria-live="polite">
            {value.length > 0 && !busy ? (
              <CheckCircle2 size={22} aria-hidden />
            ) : (
              <Upload size={22} aria-hidden />
            )}
            {busy
              ? "Uploading securely…"
              : value.length
                ? `Replace ${uploadType}`
                : `Upload ${uploadType}`}
          </span>
        )}
        <input
          type="file"
          required={missing}
          aria-invalid={!!message || undefined}
          aria-describedby={message ? id : undefined}
          onBlur={() => setTouched(true)}
          onInvalid={(event) => {
            event.preventDefault();
            setTouched(true);
            if (
              event.currentTarget.form?.querySelector("input:invalid") ===
              event.currentTarget
            )
              event.currentTarget.focus();
          }}
          accept={
            purpose === "quote"
              ? "image/jpeg,image/png,image/webp"
              : "image/jpeg,image/png,image/webp,application/pdf"
          }
          multiple={multiple}
          disabled={busy}
          onChange={async (event) => {
            const files = Array.from(event.target.files ?? []);
            if (!files.length) return;
            setBusy(true);
            setError("");
            try {
              const ids = multiple ? [...value] : [];
              for (const file of files) {
                if (ids.length >= 12) break;
                const uploaded = await uploadPrivate(file, purpose);
                ids.push(uploaded.assetId);
              }
              onChange(ids);
            } catch (failure) {
              setError(
                failure instanceof Error ? failure.message : "Upload failed",
              );
            } finally {
              setBusy(false);
              event.target.value = "";
            }
          }}
        />
      </label>
      {busy && !uploadType && <p role="status">Uploading securely…</p>}
      {message && (
        <p id={id} className="field-error" role="alert">
          {message}
        </p>
      )}
      <div className="platform-files">
        {value.map((id) => (
          <span key={id}>
            <a href={`/api/assets/${id}`} target="_blank" rel="noreferrer">
              View file
            </a>
            <button
              type="button"
              onClick={() => {
                setError("");
                onChange(value.filter((item) => item !== id));
              }}
              disabled={busy}
              aria-label={
                uploadType ? `Remove ${label}` : "Remove uploaded file"
              }
            >
              {uploadType ? "Remove" : "×"}
            </button>
          </span>
        ))}
      </div>
    </div>
  );
}
