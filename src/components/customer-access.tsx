"use client";

import { useEffect, useRef, useState } from "react";
import { Eye, EyeOff, LockKeyhole, X } from "lucide-react";
import { api } from "@/lib/operations/client";
import { ValidatedInput } from "./validated-field";

type Contact = { email: string; name?: string; phone?: string };
const normalise = (email: string) => email.trim().toLowerCase();
const endpoint = "/api/auth/customer-code";

export async function currentCustomer() {
  const { user } = await api<{ user: (Contact & { role: string }) | null }>(
    "/api/auth/me",
  );
  return user && ["customer", "business"].includes(user.role) ? user : null;
}

export function sendCustomerCode(email: string) {
  return api<{ challenge: string }>(endpoint, { action: "send", email });
}

export function CustomerDialog({
  contact,
  initialChallenge,
  initialRemember = true,
  onDone,
}: {
  contact: Contact;
  initialChallenge?: string;
  initialRemember?: boolean;
  onDone: (authenticated: boolean) => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [challenge, setChallenge] = useState(initialChallenge ?? "");
  const [code, setCode] = useState("");
  const [password, setPassword] = useState("");
  const [visible, setVisible] = useState(false);
  const [remember, setRemember] = useState(initialRemember);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [name, setName] = useState(contact.name ?? "");
  const [phone, setPhone] = useState(contact.phone ?? "");
  const register = !initialChallenge;
  const email = normalise(contact.email);
  useEffect(() => {
    const node = dialog.current!;
    node.showModal();
    return () => node.close();
  }, []);
  useEffect(() => {
    dialog.current
      ?.querySelector<HTMLInputElement>(
        challenge ? "#customer-code" : "#customer-password",
      )
      ?.focus();
  }, [challenge]);

  async function run(send = false) {
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      if (send) {
        const response = await sendCustomerCode(email);
        setCode("");
        setPassword("");
        setChallenge(response.challenge);
      } else {
        if (challenge)
          await api(endpoint, {
            action: "verify",
            email,
            challenge,
            code,
            name,
            phone,
            remember,
            register,
          });
        else
          await api("/api/auth/login", {
            email,
            password,
            remember,
            checkout: true,
          });
        window.dispatchEvent(new Event("wwp-session-change"));
        onDone(true);
      }
    } catch (failure) {
      setError(
        failure instanceof Error
          ? failure.message
          : "Unable to sign in. Try again.",
      );
    } finally {
      setBusy(false);
    }
  }
  return (
    <dialog
      ref={dialog}
      className="customer-access"
      aria-labelledby="customer-access-title"
      onCancel={(event) => {
        event.preventDefault();
        if (!busy) onDone(false);
      }}
    >
      <div className="flex items-center justify-between">
        <span className="grid size-10 place-items-center rounded-full bg-emerald-50 text-emerald-900">
          <LockKeyhole size={20} aria-hidden="true" />
        </span>
        <button
          type="button"
          className="grid size-10 place-items-center rounded-full hover:bg-gray-100"
          aria-label="Close sign-in"
          disabled={busy}
          onClick={() => onDone(false)}
        >
          <X size={20} />
        </button>
      </div>
      <h2 id="customer-access-title" className="text-2xl font-bold mt-4">
        {challenge ? "Check your email" : "Sign in to continue"}
      </h2>
      <p className="text-sm muted mt-2">
        {challenge
          ? "Enter the six-digit code we sent you. It expires in 10 minutes."
          : "Use your password or get a one-time code by email."}
      </p>
      <form
        className="mt-5"
        onSubmit={(event) => {
          event.preventDefault();
          void run();
        }}
      >
        <label htmlFor="customer-email" className="label">
          Email address
        </label>
        <input
          className="input bg-gray-50"
          id="customer-email"
          autoComplete="username"
          type="email"
          value={email}
          readOnly
        />
        {challenge ? (
          <>
            {register && !contact.name?.trim() && (
              <label className="block mt-4">
                Full name
                <ValidatedInput
                  className="input"
                  required
                  minLength={2}
                  maxLength={100}
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                />
              </label>
            )}
            {register && !contact.phone && (
              <label className="block mt-4">
                Phone number
                <ValidatedInput
                  className="input"
                  type="tel"
                  required
                  maxLength={30}
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                />
              </label>
            )}
            <label htmlFor="customer-code" className="label mt-4">
              Verification code
            </label>
            <ValidatedInput
              key={challenge}
              id="customer-code"
              className="input tracking-widest"
              autoComplete="one-time-code"
              inputMode="numeric"
              required
              pattern="[0-9]{6}"
              maxLength={6}
              prompt="Enter the six digits from your email."
              value={code}
              onChange={(e) => {
                setCode(e.target.value);
                setError("");
              }}
            />
          </>
        ) : (
          <>
            <label htmlFor="customer-password" className="label mt-4">
              Password
            </label>
            <div className="access-password">
              <ValidatedInput
                id="customer-password"
                className="input"
                type={visible ? "text" : "password"}
                autoComplete="current-password"
                maxLength={120}
                required
                value={password}
                onChange={(e) => {
                  setPassword(e.target.value);
                  setError("");
                }}
              />
              <button
                type="button"
                className="access-password-toggle"
                aria-label={visible ? "Hide password" : "Show password"}
                onClick={() => setVisible(!visible)}
              >
                {visible ? <EyeOff size={18} /> : <Eye size={18} />}
              </button>
            </div>
            <a
              className="inline-block mt-2 underline text-sm"
              href="/forgot-password"
              target="_blank"
              rel="noreferrer"
            >
              Forgot password?
            </a>
          </>
        )}
        {error && (
          <p className="field-error" role="alert">
            {error}
          </p>
        )}
        <label className="flex items-center gap-2 text-sm my-4">
          <input
            type="checkbox"
            checked={remember}
            onChange={(e) => setRemember(e.target.checked)}
          />
          Remember my customer sign-in for 30 days
        </label>
        <button className="btn btn-primary w-full" disabled={busy}>
          {busy
            ? "Please wait…"
            : challenge
              ? "Verify & continue"
              : "Log in & continue"}
        </button>
        <button
          className="btn btn-outline w-full mt-3"
          type="button"
          disabled={busy}
          onClick={() => void run(true)}
        >
          {challenge ? "Send a new code" : "Email me a code"}
        </button>
        {challenge && register && (
          <button
            type="button"
            className="text-sm underline mt-4"
            disabled={busy}
            onClick={() => {
              setChallenge("");
              setError("");
            }}
          >
            Use password instead
          </button>
        )}
        {register && (
          <p className="text-xs muted mt-4">
            New here? Verifying your email creates a free customer account using
            your details. You can set a password later.
          </p>
        )}
      </form>
    </dialog>
  );
}

type Pending = { contact: Contact; resolve: (success: boolean) => void };

export function useCustomerAccess() {
  const [pending, setPending] = useState<Pending | null>(null);
  const [matched, setMatched] = useState("");
  async function checkEmail(email: string) {
    const user = await currentCustomer().catch(() => null);
    const matches = !!user && normalise(user.email) === normalise(email);
    setMatched(matches ? normalise(email) : "");
    return matches;
  }
  async function ensure(contact?: Contact) {
    if (!contact?.email) throw Error("Enter your contact email to continue.");
    if (await checkEmail(contact.email)) return true;
    return new Promise<boolean>((resolve) => setPending({ contact, resolve }));
  }
  const dialog = pending && (
    <CustomerDialog
      contact={pending.contact}
      onDone={(success) => {
        if (success) setMatched(normalise(pending.contact.email));
        pending.resolve(success);
        setPending(null);
      }}
    />
  );
  return { ensure, dialog, checkEmail, matched };
}
