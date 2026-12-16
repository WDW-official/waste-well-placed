"use client";
import { AdminTableSummary } from "./admin-table-summary";
import { AdminPagination } from "./admin-pagination";
import { useRef, useCallback, useEffect, useState } from "react";
import { AdminCreateRecord } from "./admin-create-record";
import { Eye, Pencil } from "lucide-react";
import {
  AdminRecordModal,
  adminFieldLabel,
  type AdminRow,
} from "./admin-record-modal";
import { AdminPage } from "./admin-page";
import { toast } from "sonner";
import { SkeletonBlock, TableRowsSkeleton } from "./admin-skeleton";
import { resourceFields } from "@/lib/admin-resource-fields";
import { isExtraTariff } from "@/lib/collection-extras";
import { getLoad } from "@/lib/constants";
import { gbp } from "@/lib/utils";
type Row = AdminRow;
export function AdminResource({
  title,
  name,
  fields,
  editable = false,
}: {
  title: string;
  name: string;
  fields: string[];
  editable?: boolean;
}) {
  const [selection, setSelection] = useState<{
    row: Row;
    mode: "view" | "edit" | "price";
  } | null>(null);
  const [canCreate, setCanCreate] = useState(false);
  const [editableFields, setEditableFields] = useState<string[]>([]);
  const [rows, setRows] = useState<Row[]>([]),
    [loading, setLoading] = useState(true),
    [{ page, q }, setQuery] = useState({ page: 1, q: "" }),
    [count, setCount] = useState(0),
    [filter, setFilter] = useState("");
  const [breakdown, setBreakdown] = useState<Record<string, number> | null>(
    null,
  );
  const sequence = useRef(0);
  function search(value: string) {
    setFilter(value);
    setQuery({ page: 1, q: value.trim() });
  }
  const load = useCallback(async () => {
    const request = ++sequence.current;
    setLoading(true);
    try {
      const params = new URLSearchParams({ name, q, page: String(page) });
      const r = await fetch(`/api/admin/collections?${params}`, {
        cache: "no-store",
      });
      const j = await r.json();
      if (request !== sequence.current) return;
      if (!r.ok) throw Error(j.error);
      setRows(
        name === "tariffs"
          ? j.rows.map((row: Row) => {
              if (isExtraTariff(row.key))
                return { ...row, service: "Handling extras" };
              const load = getLoad(String(row.key));
              const service = {
                "general-waste": "Rubbish clearance",
                "garden-waste": "Garden waste",
                "construction-waste": "Construction waste",
              }[load?.service ?? ""];
              return { ...row, service: service ?? "—" };
            })
          : j.rows,
      );
      setCanCreate(j.canCreate === true);
      setEditableFields(j.editableFields ?? []);
      setCount(j.count);
      setBreakdown(j.breakdown);
    } catch (e) {
      if (request !== sequence.current) return;
      setRows([]);
      setCount(0);
      setBreakdown(null);
      toast.error(e instanceof Error ? e.message : "Could not load data");
    } finally {
      if (request === sequence.current) setLoading(false);
    }
  }, [name, page, q]);
  useEffect(() => {
    void load();
  }, [load]);
  return (
    <AdminPage title={title}>
      {breakdown && (
        <AdminTableSummary view={name} count={count} breakdown={breakdown} />
      )}
      {editable && editableFields.includes("priceMinor") && (
        <p className="muted text-sm mb-5">
          Prices are in pounds (£). Select a price to change it, or use Edit.
          {name === "tariffs" && (
            <button
              className="ml-2 underline"
              type="button"
              onClick={() =>
                search(q === "Handling extras" ? "" : "Handling extras")
              }
            >
              {q === "Handling extras"
                ? "Show all prices"
                : "Show handling extras"}
            </button>
          )}
        </p>
      )}
      {canCreate ? (
        <AdminCreateRecord
          name={name}
          onCreated={async () => {
            setFilter("");
            if (page === 1 && !q) await load();
            else setQuery({ page: 1, q: "" });
          }}
        />
      ) : (
        loading && (
          <div className="mb-6">
            <SkeletonBlock className="skeleton-button" />
          </div>
        )
      )}
      <form
        className="admin-resource-search"
        onSubmit={(event) => {
          event.preventDefault();
          search(filter);
        }}
      >
        <input
          className="input max-w-md"
          type="search"
          maxLength={100}
          placeholder={`Search all ${name}…`}
          aria-label={`Search ${title}`}
          value={filter}
          onChange={(e) => setFilter(e.target.value)}
        />
        <button className="btn btn-primary">Search</button>
        {q && (
          <button
            type="button"
            className="btn btn-outline"
            onClick={() => search("")}
          >
            Clear
          </button>
        )}
      </form>
      <div className="table-wrap">
        {loading && (
          <span className="sr-only" role="status">
            Loading records…
          </span>
        )}
        <table className="data-table" aria-busy={loading}>
          <thead>
            <tr>
              {fields.map((f) => (
                <th key={f}>
                  {resourceFields[name]?.find((field) => field.key === f)
                    ?.label ?? adminFieldLabel(f)}
                </th>
              ))}
              <th className="admin-table-actions-heading">Actions</th>
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <TableRowsSkeleton columns={fields.length + 1} />
            ) : (
              rows.map((r) => (
                <tr key={r._id}>
                  {fields.map((f) => (
                    <td
                      key={f}
                      className="max-w-64 truncate"
                      title={String(r[f] ?? "")}
                    >
                      {f === "priceMinor" &&
                      editable &&
                      editableFields.includes(f) ? (
                        <button
                          type="button"
                          className="admin-price-button"
                          title="Change price"
                          aria-label={`Change price for ${String(r.title ?? r.key ?? r._id)}`}
                          onClick={() =>
                            setSelection({ row: r, mode: "price" })
                          }
                        >
                          {gbp(Number(r[f] ?? 0))}
                          <Pencil size={14} aria-hidden="true" />
                        </button>
                      ) : resourceFields[name]?.find((field) => field.key === f)
                          ?.type === "money" ? (
                        gbp(Number(r[f] ?? 0))
                      ) : typeof r[f] === "object" ? (
                        JSON.stringify(r[f])
                      ) : (
                        String(r[f] ?? "—")
                      )}
                    </td>
                  ))}
                  <td className="admin-table-actions-cell">
                    <div className="admin-table-actions">
                      <button
                        type="button"
                        onClick={() => setSelection({ row: r, mode: "view" })}
                      >
                        <Eye size={16} aria-hidden="true" />
                        View
                      </button>
                      {editable && editableFields.length > 0 && (
                        <button
                          type="button"
                          onClick={() => setSelection({ row: r, mode: "edit" })}
                        >
                          <Pencil size={15} aria-hidden="true" />
                          Edit
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ))
            )}
            {!loading && !rows.length && (
              <tr>
                <td colSpan={fields.length + 1}>No results found</td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
      <AdminPagination
        count={count}
        page={page}
        loading={loading}
        onPageChange={(page) => setQuery({ page, q })}
      />
      {selection && (
        <AdminRecordModal
          key={selection.row._id}
          name={name}
          title={title}
          row={selection.row}
          fields={fields}
          editableFields={
            editable
              ? name === "tariffs" && isExtraTariff(selection.row.key)
                ? editableFields.filter((field) => field === "priceMinor")
                : editableFields
              : []
          }
          initialMode={selection.mode}
          onClose={() => setSelection(null)}
          onSaved={() => load()}
        />
      )}
    </AdminPage>
  );
}
