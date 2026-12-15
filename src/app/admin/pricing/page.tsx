import { AdminResource } from "@/components/admin-resource";
export default function Page() {
  return (
    <AdminResource
      title="Load prices and handling extras"
      name="tariffs"
      fields={["service", "key", "title", "priceMinor", "active"]}
      editable={true}
    />
  );
}
