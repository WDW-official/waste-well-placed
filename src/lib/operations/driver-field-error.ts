import { applicationSchema } from "./validation";

const fields = applicationSchema.innerType().shape;
const formats: Record<string, string> = {
  licenceCategories:
    "Enter up to 12 categories separated by commas, for example B, C1. Use up to 15 characters each.",
  licenceLastEight:
    "Enter exactly the last 8 characters of your driving licence number.",
  availableDays:
    "Use numbers from 0 (Sunday) to 6 (Saturday), separated by commas, for example 1, 3, 5.",
  coveragePrefixes:
    "Enter up to 60 outward postcodes separated by commas, for example SW1A, E1.",
  wasteTypes:
    "Separate waste types with commas. Choose from mixed, furniture, garden, construction and appliances.",
  yearsHeld: "Enter a whole number of years from 0 to 80.",
  points: "Enter a whole number of points from 0 to 30.",
  maximumWeightKg: "Enter a weight above 0 and up to 44,000 kg.",
  capacityKg: "Enter a capacity above 0 and up to 30,000 kg.",
  capacityM3: "Enter a volume above 0 and up to 100 m³.",
};

export function driverFieldError(
  key: string,
  value: string,
  values: Record<string, string>,
) {
  let parsed: string | number | string[] | number[] = value;
  if (
    [
      "maximumWeightKg",
      "capacityKg",
      "capacityM3",
      "yearsHeld",
      "points",
    ].includes(key)
  )
    parsed = Number(value);
  if (
    [
      "licenceCategories",
      "coveragePrefixes",
      "wasteTypes",
      "availableDays",
    ].includes(key)
  ) {
    const list = value.split(",").map((item) => item.trim());
    if (list.some((item) => !item)) return formats[key];
    if (key === "availableDays" && list.some((day) => !/^[0-6]$/.test(day)))
      return formats[key];
    parsed = key === "availableDays" ? list.map(Number) : list;
  }
  const result = fields[key as keyof typeof fields].safeParse(parsed);
  if (!result.success) {
    const issue = result.error.issues[0];
    if (formats[key]) return formats[key];
    if (issue.code === "too_small")
      return `Use at least ${issue.minimum} characters.`;
    if (issue.code === "too_big")
      return `Use at most ${issue.maximum} characters.`;
    return issue.message;
  }
  if (
    key === "availableUntil" &&
    values.availableFrom &&
    value <= values.availableFrom
  )
    return "Choose an end time after your start time.";
  if (
    key === "capacityKg" &&
    values.maximumWeightKg &&
    Number(value) > Number(values.maximumWeightKg)
  )
    return "Enter a load capacity no greater than the maximum permitted weight.";
  if (key === "dateOfBirth" && value >= new Date().toISOString().slice(0, 10))
    return "Enter a date of birth in the past.";
}
