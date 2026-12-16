import Link from "next/link";
import { pageCount } from "@/lib/admin-pagination";

export function AdminPagination({
  page,
  count,
  loading = false,
  onPageChange,
  q = "",
  filters = {},
}: {
  page: number;
  count: number;
  loading?: boolean;
  onPageChange?: (page: number) => void;
  q?: string;
  filters?: Record<string, string>;
}) {
  const pages = pageCount(count);
  function control(label: string, target: number) {
    const disabled = loading || target < 1 || target > pages;
    const className = "btn btn-outline";
    if (!disabled && !onPageChange)
      return (
        <Link
          className={className}
          href={
            "?" + new URLSearchParams({ ...filters, q, page: String(target) })
          }
        >
          {label}
        </Link>
      );
    return (
      <button
        type="button"
        className={className}
        disabled={disabled}
        onClick={onPageChange ? () => onPageChange(target) : undefined}
      >
        {label}
      </button>
    );
  }
  return (
    <nav className="admin-pagination my-4 text-sm" aria-label="Table pages">
      <div className="muted mb-2 text-center" aria-live="polite">
        {loading
          ? "Loading…"
          : count + " " + (count === 1 ? "record" : "records")}
      </div>
      <div className="flex flex-wrap items-center justify-center gap-2">
        {control("Previous", page - 1)}
        <span>
          Page {page} of {pages}
        </span>
        {control("Next", page + 1)}
      </div>
    </nav>
  );
}

export function AdminTableSearch({ q, label }: { q: string; label: string }) {
  return (
    <form method="get" className="flex items-center gap-2 flex-wrap mb-4">
      <input
        key={q}
        name="q"
        type="search"
        maxLength={100}
        defaultValue={q}
        className="input min-w-0 max-w-md"
        placeholder={label}
        aria-label={label}
      />
      <button className="btn btn-primary">Search</button>
      {q && (
        <Link href="?page=1" className="underline">
          Clear
        </Link>
      )}
    </form>
  );
}
