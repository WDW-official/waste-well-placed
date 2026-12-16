import { Types, type Model } from "mongoose";
import { adminPageSize, pageNumber } from "./admin-pagination";
import { LOADS, SPECIALIST_LOADS } from "./constants";
import { extraTariffs } from "./collection-extras";

const jobFields = [
  "reference",
  "contact.name",
  "contact.email",
  "contact.phone",
  "address.postcode",
  "address.line1",
  "address.city",
  "status",
  "paymentStatus",
];
const fields: Record<string, string[]> = {
  jobs: jobFields,
  bookings: jobFields,
  quotes: [
    "reference",
    "customer.name",
    "customer.email",
    "customer.phone",
    "address.postcode",
    "address.line1",
    "address.city",
    "status",
    "kind",
  ],
  drivers: [
    "legalName",
    "phone",
    "basedIn",
    "postcode",
    "status",
    "vehicleRegistration",
  ],
  notifications: ["subject", "event", "message", "status"],
  facilities: ["name", "address", "postcode", "permitReference", "wasteTypes"],
  enquiries: ["name", "email", "phone", "company", "message", "type", "status"],
  issues: ["kind", "note", "resolution", "status"],
  payouts: ["transferReference", "holdReason", "status"],
  users: ["name", "email", "phone", "role"],
  zones: ["name", "prefixes"],
  catalog: ["title", "key", "category"],
  tariffs: ["title", "key"],
  posts: ["slug", "title", "excerpt", "body"],
  reviews: ["name", "text"],
  services: ["title", "slug", "description", "name"],
  organizations: ["name", "legalName", "billingEmail"],
  slots: [],
};
const services = [
  { label: "Rubbish clearance", keys: LOADS.map((l) => l.key) },
  ...["garden", "construction"].map((type) => ({
    label: type + " waste",
    keys: SPECIALIST_LOADS.filter((l) => l.wasteType === type).map(
      (l) => l.key,
    ),
  })),
  { label: "Handling extras", keys: extraTariffs.map((l) => l.key) },
];
export function literalSearch(input: string) {
  return new RegExp(input.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i");
}
export function adminSearch(name: string, raw: string | null) {
  const text = raw?.trim().slice(0, 100);
  if (!text) return {};
  const pattern = literalSearch(text);
  const matches: Record<string, unknown>[] = (fields[name] ?? []).map(
    (key) => ({
      [key]: ["status", "paymentStatus", "event", "kind"].includes(key)
        ? literalSearch(text.replaceAll(" ", "_"))
        : pattern,
    }),
  );
  const compact = text.replace(/\s/g, "");
  if (/^[a-z]{1,2}\d[a-z\d]?\d[a-z]{1,2}$/i.test(compact)) {
    const postcode = new RegExp(
      compact.slice(0, -3) + "\\s?" + compact.slice(-3),
      "i",
    );
    for (const key of fields[name] ?? [])
      if (key.endsWith("postcode")) matches.push({ [key]: postcode });
  }
  if (/^[+()\d .-]+$/.test(text)) {
    const digits = text.replace(/\D/g, "").replace(/^(?:44|0)(?=\d{10}$)/, "");
    if (digits.length >= 4 && digits.length <= 15)
      for (const key of fields[name] ?? [])
        if (key.endsWith("phone"))
          matches.push({ [key]: new RegExp(digits.split("").join("[ ()-]?")) });
  }
  if (name === "tariffs") {
    const keys = services
      .filter((s) => pattern.test(s.label))
      .flatMap((s) => s.keys);
    if (keys.length) matches.push({ key: { $in: keys } });
  }
  if (/^(?:true|false|yes|no|active|inactive)$/i.test(text)) {
    const field = (
      {
        reviews: "approved",
        posts: "published",
        catalog: "active",
        zones: "active",
        slots: "active",
        tariffs: "active",
        facilities: "active",
      } as Record<string, string>
    )[name];
    if (field) matches.push({ [field]: /^(true|yes|active)$/i.test(text) });
  }
  if (/^£?\d{1,8}(?:\.\d{1,2})?$/.test(text)) {
    const money = (
      {
        catalog: "priceMinor",
        tariffs: "priceMinor",
        zones: "surchargeMinor",
        jobs: "price.totalMinor",
        quotes: "totalMinor",
        payouts: "offeredMinor",
      } as Record<string, string>
    )[name];
    if (money)
      matches.push({
        [money]: Math.round(Number(text.replace("£", "")) * 100),
      });
    if (name === "reviews") matches.push({ rating: Number(text) });
    if (name === "slots")
      matches.push({ capacity: Number(text) }, { reservedCount: Number(text) });
  }
  if (/^[a-f\d]{24}$/i.test(text))
    matches.push({ _id: new Types.ObjectId(text) });
  const dateFields: Record<string, string[]> = {
    slots: ["start", "end"],
    users: ["createdAt"],
    jobs: ["scheduledAt", "createdAt"],
    quotes: ["createdAt"],
    drivers: ["submittedAt"],
  };
  if (dateFields[name]) {
    const uk = text.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{4})$/);
    const iso = uk
      ? [uk[3], uk[2].padStart(2, "0"), uk[1].padStart(2, "0")].join("-")
      : text;
    const parts = iso.match(
      /^(\d{4})(?:-(\d{2})(?:-(\d{2})(?:[T ](\d{2})(?::(\d{2}))?)?)?)?$/,
    );
    if (parts) {
      const [, year, month, day, hour, minute] = parts;
      const start = new Date(
        Date.UTC(
          +year,
          Number(month ?? 1) - 1,
          Number(day ?? 1),
          Number(hour ?? 0),
          Number(minute ?? 0),
        ),
      );
      if (start.toISOString().startsWith(iso.replace(" ", "T"))) {
        const end = new Date(start);
        if (minute) end.setUTCMinutes(end.getUTCMinutes() + 1);
        else if (hour) end.setUTCHours(end.getUTCHours() + 1);
        else if (day) end.setUTCDate(end.getUTCDate() + 1);
        else if (month) end.setUTCMonth(end.getUTCMonth() + 1);
        else end.setUTCFullYear(end.getUTCFullYear() + 1);
        for (const field of dateFields[name])
          matches.push({ [field]: { $gte: start, $lt: end } });
      }
    }
  }
  return matches.length ? { $or: matches } : { _id: { $in: [] } };
}

export async function adminRows(
  model: Model<unknown>,
  query: Record<string, unknown>,
  params: URLSearchParams,
  select = "",
  sort: Record<string, 1 | -1> = { createdAt: -1 },
  groupBy?: string,
) {
  const page = pageNumber(params.get("page"));
  // A single grouped count supplies both the pager and the summary cards.
  const [rows, groups] = await Promise.all([
    model
      .find(query)
      .select(select)
      .sort({ ...sort, _id: -1 })
      .skip((page - 1) * adminPageSize)
      .limit(adminPageSize)
      .lean(),
    groupBy
      ? model.aggregate<{ _id: string | boolean | null; count: number }>([
          { $match: query },
          { $group: { _id: "$" + groupBy, count: { $sum: 1 } } },
        ])
      : model.countDocuments(query).then((count) => [{ _id: null, count }]),
  ]);
  const count = groups.reduce((total, group) => total + group.count, 0);
  const breakdown: Record<string, number> = Object.fromEntries(
    groups
      .filter((group) => group._id != null)
      .map((group) => [String(group._id), group.count]),
  );
  return { rows, count, page, breakdown };
}
