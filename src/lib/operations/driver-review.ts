export const policyBlocker = "The owner must approve the operations policy.";
export const driverDocuments = {
  identity: "Proof of identity",
  licence: "Driving licence",
  carrier: "Waste carrier authorisation",
  insurance: "Vehicle insurance",
  mot: "MOT certificate",
  vehicle_front: "Front of van",
  vehicle_side: "Side of van",
  vehicle_load: "Van loading area",
};
export const personalDocuments = ["identity", "licence", "carrier"];
export const reviewChecks = [
  "identity",
  "licence",
  "insurance",
  "carrier",
  "vehicle",
  "contract",
] as const;
export function reviewOptions(status: string) {
  if (status === "draft") return [];
  if (status === "more_information")
    return ["more_information", "rejected", "suspended"];
  if (status === "active") return ["more_information", "suspended"];
  if (status === "rejected") return ["more_information", "driving_review"];
  return [
    "driving_review",
    "vehicle_review",
    "compliance_review",
    "more_information",
    "active",
    "rejected",
    "suspended",
  ];
}
