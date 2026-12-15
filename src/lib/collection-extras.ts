export const collectionExtras = [
  {
    key: "stairs",
    label: "Stairs",
    description: "There are stairs to the collection",
    price: 2000,
  },
  {
    key: "longCarry",
    label: "Long carry",
    description: "There’s a long carry to the vehicle",
    price: 1500,
  },
  {
    key: "specialHandling",
    label: "Specialist handling",
    description: "My waste needs specialist handling",
    price: 2500,
  },
] as const;

type Extra = (typeof collectionExtras)[number]["key"];
export type ExtraPrice = { key: Extra; price: number };
export const extraTariffs = collectionExtras.map(({ key, label, price }) => ({
  key: "extra-" + key,
  title: label,
  base: price,
}));
export function isExtraTariff(key: unknown) {
  return extraTariffs.some((row) => row.key === key);
}
export function collectionCharges(
  selection: Record<Extra, boolean>,
  area = 0,
  prices: readonly ExtraPrice[] = collectionExtras,
) {
  const charges = { area, stairs: 0, longCarry: 0, specialHandling: 0 };
  for (const { key, price } of prices) if (selection[key]) charges[key] = price;
  return charges;
}
