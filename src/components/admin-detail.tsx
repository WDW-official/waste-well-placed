import type { ReactNode } from "react";
import { FileText, Truck, UserRound } from "lucide-react";
import { AdminStatus } from "./admin-status";

type Facts = [string, ReactNode][];
export function RecordFacts({
  items,
  hideEmpty = false,
}: {
  items: Facts;
  hideEmpty?: boolean;
}) {
  const visible = hideEmpty
    ? items.filter(([, value]) => value != null && value !== "")
    : items;
  if (!visible.length) return <p>No details provided.</p>;
  return (
    <dl className="record-facts">
      {visible.map(([label, value]) => (
        <div key={label}>
          <dt>{label}</dt>
          <dd>{value == null || value === "" ? "—" : value}</dd>
        </div>
      ))}
    </dl>
  );
}

const icons = { job: Truck, driver: UserRound, quote: FileText };
export function RecordHeader({
  kind,
  title,
  status,
  items,
  children,
}: {
  kind: keyof typeof icons;
  title: string;
  status: string;
  items: Facts;
  children?: ReactNode;
}) {
  const Icon = icons[kind];
  return (
    <header className="platform-card record-header" data-kind={kind}>
      <div className="record-identity">
        <span className="record-icon">
          <Icon size={22} aria-hidden="true" />
        </span>
        <h2>{title}</h2>
        <AdminStatus status={status} />
      </div>
      <RecordFacts items={items} />
      {children}
    </header>
  );
}

export function contactLink(
  value: string | undefined,
  method: "tel" | "mailto",
) {
  return value && <a href={method + ":" + value}>{value}</a>;
}
