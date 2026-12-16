import { describe, expect, it } from "vitest";
import {
  companyDraft,
  examplePhone,
  fillCompanyBlanks,
  prepareCompanyDraft,
} from "./company-draft";

describe("owner company draft", () => {
  it("uses an example phone and leaves approval and tax decisions to the owner", () => {
    const draft = prepareCompanyDraft(null);
    expect(draft.approved).toBe(false);
    expect(draft.phone).toBe(examplePhone);
    expect(draft.vatRegistered).toBeUndefined();
    expect(draft.companyNumber).toBe("16745107");
    expect(draft.carrierNumber).toBe("CBDU604057");
  });
  it("preserves saved details and supplies missing copy", () => {
    const draft = prepareCompanyDraft({
      phone: "+447123456789",
      email: "team@example.org",
      termsText: "Our terms",
      privacyText: "",
      vatRegistered: true,
    });
    expect(draft).toMatchObject({
      phone: "+447123456789",
      email: "team@example.org",
      termsText: "Our terms",
      privacyText: companyDraft.privacyText,
      vatRegistered: true,
    });
  });
  it("leaves published profiles alone", () => {
    const published = { approved: true, termsText: "Approved text" };
    expect(prepareCompanyDraft(published)).toEqual(published);
  });
  it("only fills blanks on request and keeps the current publication setting", () => {
    const current = {
      approved: true,
      legalName: "Existing name",
      companyNumber: "",
      termsText: "My terms",
    };
    expect(fillCompanyBlanks(current)).toMatchObject({
      ...current,
      companyNumber: "16745107",
    });
    expect(current.companyNumber).toBe("");
  });
});
