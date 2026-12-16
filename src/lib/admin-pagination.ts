export const adminPageSize = 10;

export function pageNumber(value?: string | null) {
  const n = Number(value);
  return Number.isSafeInteger(n) &&
    n > 0 &&
    n <= Math.floor(Number.MAX_SAFE_INTEGER / adminPageSize)
    ? n
    : 1;
}
export function pageCount(count: number) {
  return Math.max(1, Math.ceil(count / adminPageSize));
}

export type AdminTableParams = {
  q?: string | string[];
  page?: string | string[];
};
export function tableParams(params: AdminTableParams) {
  const q = typeof params.q === "string" ? params.q.trim().slice(0, 100) : "";
  const page = pageNumber(typeof params.page === "string" ? params.page : null);
  return { page, q, offset: (page - 1) * adminPageSize };
}
