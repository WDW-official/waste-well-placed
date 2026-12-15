import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth";
import { DriverWorkspace } from "@/components/driver-workspace";
export default async function DriverPage() {
  const user = await getSession();
  if (!user) redirect("/driver/login");
  if (user.role !== "driver") redirect("/account");
  if (user.driverPasswordPending) redirect("/driver/apply");
  return <DriverWorkspace />;
}
