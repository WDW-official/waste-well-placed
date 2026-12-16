import {
  Layers,
  Clock3,
  CircleCheck,
  CirclePause,
  Users,
  FileText,
  Truck,
  Wallet,
  ClipboardCheck,
  Mail,
  CalendarDays,
  Package,
  Tags,
  Star,
  MapPin,
  Send,
  Inbox,
  ShieldCheck,
  type LucideIcon,
} from "lucide-react";

type Metric = [string, number | string, LucideIcon];
export function TableSummary({
  items,
  label,
}: {
  items: Metric[];
  label: string;
}) {
  return (
    <dl className="admin-table-summary" aria-label={label}>
      {items.map(([title, value, Icon]) => (
        <div key={title}>
          <dt>
            <Icon size={16} aria-hidden="true" />
            {title}
          </dt>
          <dd>
            {typeof value === "number" ? value.toLocaleString("en-GB") : value}
          </dd>
        </div>
      ))}
    </dl>
  );
}
const activeLists: Record<string, [string, LucideIcon]> = {
  tariffs: ["Rates", Tags],
  catalog: ["Items", Package],
  slots: ["Slots", CalendarDays],
  zones: ["Areas", MapPin],
  facilities: ["Facilities", MapPin],
};
export function AdminTableSummary({
  view,
  count,
  breakdown,
}: {
  view: string;
  count: number;
  breakdown: Record<string, number>;
}) {
  const sum = (...keys: string[]) =>
    keys.reduce((n, key) => n + (breakdown[key] ?? 0), 0);
  const active = activeLists[view];
  const metrics: Record<string, Metric[]> = {
    jobs: [
      ["Jobs", count, Truck],
      ["Pending payment", sum("pending_payment"), Wallet],
      ["Confirmed", sum("confirmed"), CalendarDays],
      ["Completed", sum("completed"), CircleCheck],
    ],
    quotes: [
      ["Quotes", count, FileText],
      ["New", sum("new"), Inbox],
      ["In review", sum("reviewing"), ClipboardCheck],
      ["Awaiting customer", sum("awaiting_customer"), Clock3],
    ],
    drivers: [
      ["Applications", count, FileText],
      [
        "For review",
        sum(
          "submitted",
          "driving_review",
          "vehicle_review",
          "compliance_review",
        ),
        ClipboardCheck,
      ],
      ["More info needed", sum("more_information"), Clock3],
      ["Active drivers", sum("active"), Truck],
    ],
    users: [
      ["Accounts", count, Users],
      ["Customers", sum("customer", "business"), Layers],
      ["Drivers", sum("driver"), Truck],
      [
        "Staff",
        sum(
          "crew",
          "dispatcher",
          "compliance",
          "finance",
          "admin",
          "superadmin",
        ),
        ShieldCheck,
      ],
    ],
    posts: [
      ["Posts", count, FileText],
      ["Published", sum("true"), CircleCheck],
      ["Drafts", sum("false"), Clock3],
    ],
    reviews: [
      ["Reviews", count, Star],
      ["Approved", sum("true"), CircleCheck],
      ["Unapproved", sum("false"), Clock3],
    ],
    issues: [
      ["Issues", count, Layers],
      ["Open", sum("open"), Clock3],
      ["Resolved", sum("resolved"), CircleCheck],
    ],
    payouts: [
      ["Payouts", count, Wallet],
      ["Scheduled", sum("scheduled"), CalendarDays],
      ["Held", sum("held"), CirclePause],
      ["Paid", sum("paid"), CircleCheck],
    ],
    notifications: [
      ["Notifications", count, Mail],
      ["Pending", sum("pending", "sending"), Clock3],
      ["Sent", sum("sent"), Send],
      ["Failed", sum("failed"), CirclePause],
    ],
  };
  const items: Metric[] | undefined = active
    ? [
        [active[0], count, active[1]],
        ["Active", sum("true"), CircleCheck],
        ["Inactive", sum("false"), CirclePause],
      ]
    : metrics[view];
  return items ? <TableSummary items={items} label="Table summary" /> : null;
}
