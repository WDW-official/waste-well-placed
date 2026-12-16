const tones: Record<string, string> = {
  new: "blue",
  submitted: "blue",
  offered: "blue",
  scheduled: "blue",
  sending: "blue",
  assigned: "blue",
  confirmed: "teal",
  approved: "teal",
  active: "teal",
  accepted: "teal",
  collected: "teal",
  arrived: "teal",
  paid: "green",
  completed: "green",
  verified: "green",
  sent: "green",
  resolved: "green",
  closed: "green",
  pending: "amber",
  pending_payment: "amber",
  awaiting_customer: "amber",
  awaiting_schedule: "amber",
  more_information: "amber",
  part_paid: "amber",
  deposit_paid: "amber",
  conditional: "amber",
  held: "amber",
  open: "amber",
  on_hold: "amber",
  reviewing: "purple",
  payment_review: "purple",
  driving_review: "purple",
  vehicle_review: "purple",
  compliance_review: "purple",
  evidence_submitted: "purple",
  at_facility: "purple",
  en_route: "purple",
  refunded: "purple",
  failed: "red",
  rejected: "red",
  cancelled: "red",
  disputed: "red",
  suspended: "red",
  retry_limit_reached: "red",
};
export function AdminStatus({ status }: { status?: string }) {
  if (!status) return <>—</>;
  const key = status.toLowerCase().replaceAll(" ", "_");
  return (
    <span
      className="platform-badge admin-status"
      data-tone={tones[key] ?? "slate"}
    >
      {status.replaceAll("_", " ")}
    </span>
  );
}
