"use client";
import { useEffect, useRef, useState } from "react";
import { parseUKPhone } from "@/lib/uk-phone";
import { ValidatedInput } from "./validated-field";

type PhoneInputProps = {
  id: string;
  value: string;
  onValueChange: (value: string) => void;
  required?: boolean;
  disabled?: boolean;
  className?: string;
};

function displayNumber(value: string) {
  return parseUKPhone(value)?.formatNational() ?? value;
}

export function PhoneInput({
  id,
  value,
  onValueChange,
  required,
  disabled,
  className = "",
}: PhoneInputProps) {
  const [text, setText] = useState(() => displayNumber(value));
  const emittedValue = useRef(value);

  useEffect(() => {
    if (value === emittedValue.current) return;
    emittedValue.current = value;
    setText(displayNumber(value));
  }, [value]);

  return (
    <div className={`phone-field ${className}`}>
      <span className="phone-prefix" id={`${id}-prefix`}>
        <span aria-hidden="true">🇬🇧</span>
        <span className="sr-only">United Kingdom </span>
        +44
      </span>
      <ValidatedInput
        aria-describedby={`${id}-prefix`}
        id={id}
        type="tel"
        autoComplete="tel"
        inputMode="tel"
        className="input"
        placeholder="07123 456789"
        required={required}
        disabled={disabled}
        maxLength={30}
        value={text}
        onChange={(event) => {
          const raw = event.target.value;
          setText(raw);
          emittedValue.current = parseUKPhone(raw)?.number ?? raw;
          onValueChange(emittedValue.current);
        }}
        onBlur={() => setText(displayNumber(text))}
      />
    </div>
  );
}
