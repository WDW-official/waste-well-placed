import Link from "next/link";
import { ArrowLeft } from "lucide-react";

export type BackDestination = { href: string; label: string };

export function BackLink({
  href,
  label,
  compact = false,
}: BackDestination & { compact?: boolean }) {
  return (
    <Link
      href={href}
      className={compact ? "page-back page-back-icon" : "page-back"}
      aria-label={`Back to ${label}`}
      title={`Back to ${label}`}
    >
      <ArrowLeft size={19} aria-hidden="true" />
      {!compact && <span>{label}</span>}
    </Link>
  );
}
