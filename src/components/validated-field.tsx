"use client";
import {
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type ComponentPropsWithoutRef,
  type FormEvent,
} from "react";
import {
  getCountryCallingCode,
  parsePhoneNumberFromString,
  type CountryCode,
} from "libphonenumber-js/min";
import { z } from "zod";
import { postcode } from "@/lib/validation";

type Control = HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement;
type Rules = {
  prompt?: string;
  validate?: (value: string) => string | undefined;
  country?: CountryCode;
  "aria-describedby"?: string;
};

const email = z.string().email();
const postcodePrompt = "Enter a full UK postcode, for example SW1A 1AA.";

function explain(field: Control, { prompt, validate, country }: Rules) {
  const { type, validity, required } = field;
  const password =
    field.autocomplete === "new-password" ||
    field.autocomplete === "current-password" ||
    type === "password";
  const value = password ? field.value : field.value.trim();
  const label =
    field.labels?.[0]?.firstChild?.textContent?.trim() ||
    field.getAttribute("aria-label");
  const isPostcode =
    field.autocomplete === "postal-code" || field.name === "postcode";
  if (validity.badInput)
    return type === "number"
      ? "Enter a number."
      : "Enter a complete " + type + ".";
  if (!value && !required) return;
  if (
    type === "email" &&
    (!email.safeParse(value).success || validity.typeMismatch)
  )
    return "Enter an email address, for example name@example.com.";
  if (isPostcode && !postcode.safeParse(value).success) return postcodePrompt;
  if (type === "tel") {
    const number = parsePhoneNumberFromString(value, {
      defaultCountry: country ?? "GB",
      extract: false,
    });
    if (
      !number?.isPossible() ||
      (country && number.countryCallingCode !== getCountryCallingCode(country))
    )
      return !country || country === "GB"
        ? "Enter a complete phone number, for example 07700 900123."
        : "Enter a complete phone number for the selected country.";
  }
  if (type === "checkbox")
    return validity.valueMissing
      ? (prompt ?? "Tick this box to continue.")
      : undefined;
  if (!value || validity.valueMissing) {
    if (prompt) return prompt;
    if (field.name === "confirmPassword") return "Repeat your new password.";
    if (password && "minLength" in field && field.minLength > 1)
      return `Choose a password with at least ${field.minLength} characters.`;
    if (password) return "Enter your password.";
    if (type === "datetime-local") return "Choose a date and time.";
    if (type === "date" || type === "time")
      return `Choose ${label?.toLowerCase() || "a " + type}.`;
    if (label?.includes("?")) return "Enter an answer to this question.";
    return label
      ? `Enter ${label.toLowerCase().replace(/[?.]$/, "")}.`
      : "Fill in this field to continue.";
  }
  const custom = validate?.(value);
  if (custom) return custom;
  if ("minLength" in field && value.length < field.minLength)
    return `Use at least ${field.minLength} characters${password ? " for your password" : ""}.`;
  if (
    "maxLength" in field &&
    field.maxLength >= 0 &&
    value.length > field.maxLength
  )
    return `Use no more than ${field.maxLength} characters.`;
  if (field instanceof HTMLInputElement) {
    if (validity.rangeUnderflow)
      return type === "date"
        ? `Choose ${field.min} or a later date.`
        : `Enter a value of at least ${field.min}.`;
    if (validity.rangeOverflow)
      return `Enter a value no greater than ${field.max}.`;
    if (validity.stepMismatch) {
      if (field.step === "0.01") return "Use no more than two decimal places.";
      if (type === "number" && (!field.step || field.step === "1"))
        return "Enter a whole number.";
      return field.validationMessage;
    }
    if (validity.patternMismatch)
      return prompt || field.title || "Check the format of this entry.";
  }
  if (!validity.valid) return field.validationMessage;
}

// Keep native form gating in sync even when a saved value or a related field changes.
export function useFieldValidation<T extends Control = HTMLInputElement>(
  rules: Rules = {},
) {
  const ref = useRef<T>(null);
  const touched = useRef(false);
  const [message, setMessage] = useState<string>();
  const id = useId();
  function check(show = false) {
    const field = ref.current;
    if (!field) return;
    if (show) touched.current = true;
    field.setCustomValidity("");
    const issue = explain(field, rules);
    field.setCustomValidity(issue ?? "");
    if (touched.current && message !== issue) setMessage(issue);
  }
  useLayoutEffect(() => {
    check();
  });
  const bindings = {
    ref,
    "aria-invalid": message ? true : undefined,
    "aria-describedby":
      [rules["aria-describedby"], message && id].filter(Boolean).join(" ") ||
      undefined,
    onInput: () => check(),
    onBlurCapture: () => check(true),
    onInvalid: (event: FormEvent<T>) => {
      event.preventDefault();
      check(true);
      const field = event.currentTarget;
      if (
        field.form?.querySelector(
          "input:invalid, textarea:invalid, select:invalid",
        ) === field
      )
        field.focus();
    },
  };
  return {
    bindings,
    error: message && (
      <span id={id} className="field-error inline-field-error" role="alert">
        {message}
      </span>
    ),
  };
}

export function ValidatedInput({
  prompt,
  validate,
  country,
  ...props
}: ComponentPropsWithoutRef<"input"> & Rules) {
  const { bindings, error } = useFieldValidation({
    prompt,
    validate,
    country,
    "aria-describedby": props["aria-describedby"],
  });
  return (
    <>
      <input {...props} {...bindings} />
      {error}
    </>
  );
}

export function ValidatedTextarea({
  prompt,
  validate,
  ...props
}: ComponentPropsWithoutRef<"textarea"> & Rules) {
  const { bindings, error } = useFieldValidation<HTMLTextAreaElement>({
    prompt,
    validate,
    "aria-describedby": props["aria-describedby"],
  });
  return (
    <>
      <textarea {...props} {...bindings} />
      {error}
    </>
  );
}

export function ValidatedSelect({
  prompt,
  ...props
}: ComponentPropsWithoutRef<"select"> & Rules) {
  const { bindings, error } = useFieldValidation<HTMLSelectElement>({ prompt });
  return (
    <>
      <select {...props} {...bindings} />
      {error}
    </>
  );
}

export function jsonError(value: string) {
  try {
    JSON.parse(value);
  } catch {
    return "Enter valid JSON. Use double quotes around keys and text, and remove trailing commas.";
  }
}

export function RequiredCheck({
  children,
  labelClass,
  prompt,
  ...input
}: ComponentPropsWithoutRef<"input"> & { labelClass: string; prompt: string }) {
  const { bindings, error } = useFieldValidation({ prompt });
  return (
    <div>
      <label className={labelClass}>
        <input type="checkbox" required {...input} {...bindings} />
        {children}
      </label>
      {error}
    </div>
  );
}

export function RequiredChoice({
  children,
  prompt,
}: {
  children: React.ReactNode;
  prompt: string;
}) {
  const [missing, setMissing] = useState(false);
  const id = useId();
  return (
    <fieldset
      aria-describedby={missing ? id : undefined}
      aria-invalid={missing || undefined}
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget))
          setMissing(!event.currentTarget.querySelector("input:checked"));
      }}
      onChange={() => setMissing(false)}
      onInvalid={(event) => {
        event.preventDefault();
        setMissing(true);
        const field = event.target as HTMLInputElement;
        if (field.form?.querySelector("input:invalid") === field) field.focus();
      }}
    >
      {children}
      {missing && (
        <span className="field-error inline-field-error" id={id} role="alert">
          {prompt}
        </span>
      )}
    </fieldset>
  );
}
