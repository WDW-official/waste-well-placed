import { describe, expect, it } from "vitest";
import { driverFieldError } from "./driver-field-error";

describe("driver application field feedback", () => {
  it.each([
    ["points", "1.5", "3"],
    ["yearsHeld", "81", "1"],
    ["licenceLastEight", "123", "TEST1234"],
    ["dvlaCheckCode", "ab", "ABC123"],
    ["coveragePrefixes", "London", "SW1A, E1"],
    ["coveragePrefixes", "E1, SW1A 1", "E1, SW1A 1AA"],
    ["availableDays", "1,,7", "0, 1, 6"],
    ["wasteTypes", "wood", "mixed, garden"],
    ["capacityM3", "0", "10.5"],
    ["maximumWeightKg", "44001", "3500"],
    ["vehicleMakeModel", "a", "Ford Transit"],
  ])("explains invalid %s and accepts a correction", (key, bad, good) => {
    expect(driverFieldError(key, bad, {})).toBeTruthy();
    expect(driverFieldError(key, good, {})).toBeUndefined();
  });
  it("checks the current start time and weight limit", () => {
    const check = (start: string, weight: string) => [
      driverFieldError("availableUntil", "17:00", { availableFrom: start }),
      driverFieldError("capacityKg", "1300", { maximumWeightKg: weight }),
    ];
    expect(check("17:00", "1200")).toEqual([
      expect.stringContaining("after"),
      expect.stringContaining("maximum"),
    ]);
    expect(check("08:00", "3500")).toEqual([undefined, undefined]);
  });
});
