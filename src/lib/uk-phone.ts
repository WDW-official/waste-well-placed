import { parsePhoneNumberFromString } from "libphonenumber-js/max";
import { z } from "zod";

export const ukPhonePrompt =
  "Enter a valid UK phone number, for example 07123 456789 or +44 20 7946 0000.";

export function parseUKPhone(value: string) {
  const text = value.trim();
  if (text.length > 30 || !/^\+?[\d ().-]+$/.test(text)) return;
  const compact = text.replace(/[ ().-]/g, "");
  if (!/^(?:0[1-9]|(?:\+44|0044)0?[1-9])\d+$/.test(compact)) return;
  const phone = parsePhoneNumberFromString(compact, {
    defaultCountry: "GB",
    extract: false,
  });
  // The +44 calling code is shared with other territories.
  if (phone?.country === "GB" && phone.isValid()) return phone;
}

export const ukPhone = z
  .string()
  .trim()
  .transform((value, ctx) => {
    const phone = parseUKPhone(value);
    if (phone) return String(phone.number);
    ctx.addIssue({ code: "custom", message: ukPhonePrompt });
    return z.NEVER;
  });

export const blankOrUKPhone = z.string().trim().pipe(z.literal("").or(ukPhone));
