import { describe, expect, it } from "vitest";
import { GET } from "@/app/api/phone-countries/route";
import { blankOrUKPhone, ukPhone, ukPhonePrompt } from "./uk-phone";
import { enquirySchema, registerSchema } from "./validation";

describe("UK phone numbers", () => {
  it("offers only the UK to older clients", async () => {
    expect((await GET().json()).countries).toEqual([
      { code: "GB", name: "United Kingdom", callingCode: "+44", flag: "🇬🇧" },
    ]);
  });
  it.each([
    ["07123 456789", "+447123456789"],
    ["+44 7123 456789", "+447123456789"],
    ["0044 7123 456789", "+447123456789"],
    ["(020) 7946-0000", "+442079460000"],
    ["+44 (0)20 7946 0000", "+442079460000"],
  ])("normalises %s", (raw, expected) => {
    expect(ukPhone.parse(raw)).toBe(expected);
  });
  it.each([
    "+1 213 373 4253",
    "0033 1 42 68 53 00",
    "+2348031234567",
    "08031234567",
    "+44 1534 123456",
    "01481 700000",
    "01624 756000",
    "123",
    "00000000000",
    "07123456789 ext 1",
    "call 07123456789",
    "07123456789012345",
  ])("rejects %s even when optional", (raw) => {
    for (const schema of [ukPhone, blankOrUKPhone]) {
      const result = schema.safeParse(raw);
      expect(result.success).toBe(false);
      expect(result.error?.issues[0].message).toBe(ukPhonePrompt);
    }
  });
  it("permits blanks only on optional fields", () => {
    expect(ukPhone.safeParse("").success).toBe(false);
    expect(blankOrUKPhone.parse("  ")).toBe("");
    for (const schema of [
      registerSchema.shape.phone,
      enquirySchema.shape.phone,
    ]) {
      expect(schema.safeParse(undefined).success).toBe(true);
      expect(schema.safeParse("").success).toBe(true);
      expect(schema.safeParse("+12133734253").success).toBe(false);
    }
  });
});
