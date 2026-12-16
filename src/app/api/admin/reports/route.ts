import { csvCell } from "@/lib/business";
import { connectDB } from "@/lib/db";
import { errorResponse } from "@/lib/http";
import { requireUser, requireCondition } from "@/lib/operations/security";
import {
  activityFields,
  activityRows,
  activityValues,
  availableReports,
  validPeriod,
  type ReportName,
} from "@/lib/admin-reports";
import { paymentRows, type ReportPeriod } from "@/lib/payment-report";
import { londonDate } from "@/lib/collection-slots";

async function* rows(name: ReportName, period: ReportPeriod, q: string) {
  if (name === "payments") {
    yield [
      "Booking",
      "Payment date",
      "Job status",
      "Payment",
      "Amount paid (GBP)",
      "Refunds (GBP)",
      "After refunds (GBP)",
      "Disputed (GBP)",
      "Estimated",
    ];
    for await (const row of paymentRows(period, q)) {
      yield [
        row.reference,
        row.day,
        row.status,
        row.paymentStatus,
        ...[row.paid, row.refunds, row.paid - row.refunds, row.disputed].map(
          (n) => (n / 100).toFixed(2),
        ),
        row.estimated ? "Yes" : "No",
      ];
    }
  } else {
    yield activityFields[name];
    for await (const row of activityRows(name, period, q))
      yield activityValues(name, row);
  }
}
export async function GET(req: Request) {
  try {
    const user = await requireUser();
    const params = new URL(req.url).searchParams;
    const name = availableReports(user.role).find(
      (key) => key === params.get("report"),
    );
    requireCondition(name, "Report unavailable", 403);
    const period = {
      from: params.get("from") || "",
      to: params.get("to") || "",
    };
    requireCondition(validPeriod(period), "Choose a valid date range");
    await connectDB();
    const source = rows(
      name,
      period,
      (params.get("q") || "").trim().slice(0, 100),
    );
    const encoder = new TextEncoder();
    const stream = new ReadableStream({
      start(controller) {
        controller.enqueue(encoder.encode("\uFEFF"));
      },
      async pull(controller) {
        const next = await source.next();
        if (next.done) return controller.close();
        controller.enqueue(
          encoder.encode(next.value.map(csvCell).join(",") + "\r\n"),
        );
      },
      async cancel() {
        await source.return(undefined);
      },
    });
    return new Response(stream, {
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition":
          'attachment; filename="' + name + "-" + londonDate() + '.csv"',
        "Cache-Control": "private, no-store",
      },
    });
  } catch (error) {
    return errorResponse(error);
  }
}
