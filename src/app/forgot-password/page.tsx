import { PageTitle } from "@/components/page-title";
import { PasswordRecovery } from "@/components/password-recovery";

export const metadata = {
  title: "Account recovery",
  robots: { index: false, follow: false },
};

export default async function Forgot({
  searchParams,
}: {
  searchParams: Promise<{ from?: string }>;
}) {
  const driver = (await searchParams).from === "driver";
  return (
    <>
      <PageTitle
        back={
          driver
            ? { href: "/driver/login", label: "Driver sign in" }
            : { href: "/login", label: "Sign in" }
        }
        title="Account recovery"
      />
      <div className="container section max-w-lg">
        <PasswordRecovery />
      </div>
    </>
  );
}
