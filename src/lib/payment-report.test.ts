import { describe, expect, it } from "vitest";
import { paymentSeries, validDay } from "./payment-report";

describe("payment report periods", () => {
  it("checks calendar dates including leap days", () => {
    expect(validDay("2024-02-29")).toBe(true);
    expect(validDay("2026-02-29")).toBe(false);
    expect(validDay("2026-13-01")).toBe(false);
  });
  it("keeps quiet days across the UK clock change", () => {
    const series = paymentSeries([], "2026-03-28", "2026-03-30");
    expect(series.points.map((p) => p.day)).toEqual([
      "2026-03-28",
      "2026-03-29",
      "2026-03-30",
    ]);
    expect(series.points.every((p) => p.paid === 0)).toBe(true);
  });
  it("starts weeks at the requested date and includes the final partial week", () => {
    const series = paymentSeries(
      [
        { _id: "2026-01-08", paid: 200, count: 1 },
        { _id: "2026-01-09", paid: 300, count: 2 },
        { _id: "2026-02-02", paid: 400, count: 1 },
      ],
      "2026-01-02",
      "2026-02-02",
    );
    expect(series.unit).toBe("week");
    expect(series.points.map((p) => p.paid)).toEqual([200, 300, 0, 0, 400]);
  });
  it("groups partial months across a year boundary", () => {
    const series = paymentSeries(
      [
        { _id: "2025-12-01", paid: 100, count: 1 },
        { _id: "2025-12-31", paid: 200, count: 2 },
      ],
      "2025-11-30",
      "2026-04-01",
    );
    expect(series.unit).toBe("month");
    expect(series.points[1]).toEqual({ day: "2025-12", paid: 300, count: 3 });
    expect(series.points[5].day).toBe("2026-04");
  });
});
