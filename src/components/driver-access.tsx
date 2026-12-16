"use client";
import { RequiredChoice, ValidatedInput } from "@/components/validated-field";
import { Eye, EyeOff, Truck, ChevronDown } from "lucide-react";
import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { api } from "@/lib/operations/client";
import { Select } from "./select";
import { DriverEmailAccess } from "./driver-email-access";

export function DriverAccess({ register = false }: { register?: boolean }) {
  const router = useRouter();
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [licence, setLicence] = useState("");
  const [vanSize, setVanSize] = useState("");
  const [ownsVan, setOwnsVan] = useState("");
  return (
    <div className={register ? "platform-stack" : "access-driver-stack"}>
      <form
        className={
          register
            ? "platform-card platform-form max-w-lg driver-start-card"
            : "access-card access-form access-driver-form"
        }
        onSubmit={async (event) => {
          event.preventDefault();
          if (busy || (register && (licence !== "yes" || !ownsVan))) return;
          setBusy(true);
          setError("");
          const form = new FormData(event.currentTarget);
          try {
            await api(`/api/driver/${register ? "register" : "login"}`, {
              ...Object.fromEntries(form),
              ...(register
                ? {
                    hasFullUkLicence: licence === "yes",
                    ownsVan: ownsVan === "yes",
                  }
                : {}),
            });
            router.push(register ? "/driver/apply" : "/driver");
            router.refresh();
          } catch (failure) {
            setError(
              failure instanceof Error ? failure.message : "Unable to continue",
            );
          } finally {
            setBusy(false);
          }
        }}
      >
        {!register && (
          <>
            <div className="access-card-title">
              <div className="access-card-icon">
                <Truck size={23} aria-hidden="true" />
              </div>
              <h2>Driver sign in</h2>
            </div>
            <p className="access-card-description">
              Ready for your next collection? Start here.
            </p>
          </>
        )}
        {register && (
          <>
            <h2>Start your application</h2>
            <p>
              No password is needed to apply. If approved, we’ll email you a
              secure link to set one.
            </p>
            <RequiredChoice prompt="Choose yes or no to continue.">
              <legend className="font-bold mb-3">
                Do you have a full UK driving licence?
              </legend>
              <div className="flex flex-wrap gap-5">
                {["yes", "no"].map((answer) => (
                  <label className="platform-checkbox" key={answer}>
                    <input
                      type="radio"
                      name="licenceAnswer"
                      value={answer}
                      checked={licence === answer}
                      required
                      onChange={() => setLicence(answer)}
                    />
                    {answer === "yes" ? "Yes" : "No"}
                  </label>
                ))}
              </div>
            </RequiredChoice>
            {licence === "no" && (
              <p className="field-error" role="status">
                You’re not eligible to apply without a full UK driving licence.
              </p>
            )}
          </>
        )}
        {(!register || licence === "yes") && (
          <>
            {register && (
              <>
                <label>
                  Full legal name
                  <ValidatedInput
                    className="input"
                    name="name"
                    minLength={2}
                    required
                    maxLength={100}
                    autoComplete="name"
                  />
                </label>
                <label>
                  UK phone
                  <ValidatedInput
                    className="input"
                    name="phone"
                    type="tel"
                    required
                    minLength={8}
                    maxLength={30}
                    autoComplete="tel"
                  />
                </label>
                <label>
                  Where are you based?
                  <ValidatedInput
                    className="input"
                    name="basedIn"
                    prompt="Enter the town or city where you are based."
                    required
                    minLength={2}
                    maxLength={100}
                    autoComplete="address-level2"
                    placeholder="Town or city"
                  />
                </label>
                <label>
                  Residential postcode
                  <ValidatedInput
                    className="input"
                    name="postcode"
                    required
                    maxLength={10}
                    autoComplete="postal-code"
                  />
                </label>
                <RequiredChoice prompt="Choose yes or no to continue.">
                  <legend className="font-bold mb-3">Do you own a van?</legend>
                  <div className="flex flex-wrap gap-5">
                    {["yes", "no"].map((answer) => (
                      <label className="platform-checkbox" key={answer}>
                        <input
                          type="radio"
                          name="vanAnswer"
                          value={answer}
                          checked={ownsVan === answer}
                          required
                          onChange={() => setOwnsVan(answer)}
                        />
                        {answer === "yes" ? "Yes" : "No"}
                      </label>
                    ))}
                  </div>
                </RequiredChoice>
                {ownsVan === "yes" && (
                  <>
                    <label>
                      What van do you own?
                      <ValidatedInput
                        className="input"
                        name="vehicleMakeModel"
                        prompt="Enter your van’s make and model."
                        required
                        minLength={2}
                        pattern=".*\S.*"
                        maxLength={100}
                        placeholder="Make and model, e.g. Ford Transit"
                      />
                    </label>
                    <label>
                      What size is your van?
                      <Select
                        name="vanSize"
                        aria-label="What size is your van?"
                        placeholder="Choose van size"
                        requiredMessage="Choose your van size."
                        value={vanSize}
                        onValueChange={setVanSize}
                        options={[
                          "Small van",
                          "Medium van",
                          "Large van",
                          "Luton van",
                          "Other",
                        ].map((size) => ({ value: size, label: size }))}
                      />
                    </label>
                  </>
                )}
                {ownsVan === "no" && (
                  <p className="muted">
                    You can still apply. Any company-vehicle work is subject to
                    availability and approval.
                  </p>
                )}
              </>
            )}
            <label>
              Email address
              <ValidatedInput
                className="input"
                name="email"
                type="email"
                autoComplete="email"
                required
                maxLength={254}
              />
            </label>
            {!register && (
              <label>
                Password
                <div className="access-password">
                  <ValidatedInput
                    className="input"
                    name="password"
                    type={showPassword ? "text" : "password"}
                    autoComplete="current-password"
                    required
                    maxLength={120}
                  />
                  <button
                    type="button"
                    className="access-password-toggle"
                    aria-label={
                      showPassword ? "Hide password" : "Show password"
                    }
                    aria-pressed={showPassword}
                    onClick={() => setShowPassword(!showPassword)}
                  >
                    {showPassword ? <EyeOff size={19} /> : <Eye size={19} />}
                  </button>
                </div>
              </label>
            )}
            {!register && (
              <Link
                href="/forgot-password?from=driver"
                className="access-forgot"
              >
                Forgot your password?
              </Link>
            )}
            {error && (
              <p
                role="alert"
                className={register ? "field-error" : "access-error"}
              >
                {error}
              </p>
            )}
            <button
              className={register ? "btn btn-primary" : "btn access-submit"}
              disabled={busy}
            >
              {busy
                ? "Please wait…"
                : register
                  ? "Continue application"
                  : "Sign in as a driver"}
            </button>
          </>
        )}
        <p className={register ? "driver-start-signin" : "access-switch"}>
          {register ? "Already applied?" : "New to the team?"}{" "}
          <Link
            className="underline"
            href={register ? "/driver/login" : "/driver/apply"}
          >
            {register ? "Sign in or request an access link" : "Apply to drive"}
          </Link>
        </p>
        {register && (
          <Link
            className="underline driver-start-privacy"
            href="/privacy"
            target="_blank"
            rel="noreferrer"
          >
            How we use your application details
          </Link>
        )}
      </form>
      {!register && (
        <>
          <details className="access-email-card">
            <summary>
              Applied without a password? <ChevronDown size={18} />
            </summary>
            <DriverEmailAccess />
          </details>
        </>
      )}
    </div>
  );
}
