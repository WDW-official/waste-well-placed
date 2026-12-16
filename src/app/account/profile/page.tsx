import { BackLink } from "@/components/back-link";
import { ProfileForm } from "@/components/profile-form";
import { getSession } from "@/lib/auth";
import { LogoutButton } from "@/components/logout-button";
export default async function Profile() {
  const u = await getSession();
  return (
    <>
      <BackLink href="/account" label="Overview" />
      <h1>My profile</h1>
      <div className="card p-7 max-w-xl">
        <h2>Contact details</h2>
        <p className="mt-3">
          <strong>Email:</strong> {u?.email}
        </p>
        <p className="mt-3">
          <strong>Account type:</strong> {u?.role}
        </p>
        <ProfileForm name={u?.name ?? ""} phone={u?.phone ?? ""} />
        <div className="mt-6">
          <LogoutButton />
        </div>
      </div>
    </>
  );
}
