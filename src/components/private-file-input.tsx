"use client";
import { useId, useState } from "react";
import { uploadPrivate } from "@/lib/operations/client";
export function PrivateFileInput({
  label,
  purpose,
  value,
  onChange,
  multiple = false,
  required = false,
}: {
  label: string;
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
      ? `Upload ${label} evidence to continue.`
      : "");
  return (
    <div className="platform-upload">
      <label className="label">
        {label}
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
      {busy && <p role="status">Uploading securely…</p>}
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
              onClick={() => onChange(value.filter((item) => item !== id))}
              aria-label="Remove uploaded file"
            >
              ×
            </button>
          </span>
        ))}
      </div>
    </div>
  );
}
