"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { createContext, useContext, useEffect, useRef, useState } from "react";
import {
  ArrowUpRight,
  CalendarDays,
  Check,
  ChevronDown,
  FileText,
  LayoutGrid,
  UserRound,
} from "lucide-react";
import { initials } from "@/lib/utils";
import { LogoutButton } from "./logout-button";

type Identity = { name: string; role: string };
const Session = createContext<Identity | null | undefined>(undefined);

export function SessionProvider({ children }: { children: React.ReactNode }) {
  const path = usePathname();
  const [user, setUser] = useState<Identity | null>();
  useEffect(() => {
    let pending: AbortController | undefined;
    const refresh = async () => {
      pending?.abort();
      const controller = new AbortController();
      pending = controller;
      try {
        const response = await fetch("/api/auth/me", {
          cache: "no-store",
          signal: controller.signal,
        });
        if (!response.ok) throw Error();
        const { user } = await response.json();
        if (!controller.signal.aborted)
          setUser(user ? { name: user.name, role: user.role } : null);
      } catch {
        if (!controller.signal.aborted) setUser(null);
      }
    };
    void refresh();
    window.addEventListener("wwp-session-change", refresh);
    window.addEventListener("focus", refresh);
    window.addEventListener("pageshow", refresh);
    return () => {
      pending?.abort();
      window.removeEventListener("wwp-session-change", refresh);
      window.removeEventListener("focus", refresh);
      window.removeEventListener("pageshow", refresh);
    };
  }, [path]);
  return <Session.Provider value={user}>{children}</Session.Provider>;
}

const destinations: Record<string, string> = {
  customer: "/account",
  business: "/portal",
  driver: "/driver",
  crew: "/crew",
  admin: "/admin",
  superadmin: "/admin",
  dispatcher: "/admin",
  finance: "/admin",
  compliance: "/admin",
};

const sections = [
  { label: "Overview", href: "/account", Icon: LayoutGrid },
  { label: "Bookings", href: "/account/bookings", Icon: CalendarDays },
  { label: "Documents", href: "/account/documents", Icon: FileText },
  { label: "Profile", href: "/account/profile", Icon: UserRound },
];

export function AccountNavigation() {
  const path = usePathname();
  return (
    <nav className="account-tabs" aria-label="My account navigation">
      {sections.map(({ label, href, Icon }) => (
        <Link
          key={href}
          href={href}
          aria-current={
            path === href ||
            (href !== "/account" && path.startsWith(href + "/"))
              ? "page"
              : undefined
          }
        >
          <Icon size={19} aria-hidden />
          {label}
        </Link>
      ))}
    </nav>
  );
}

function Avatar({ name }: { name: string }) {
  return (
    <span className="member-avatar" aria-hidden>
      {initials(name) || <UserRound size={18} />}
      <span>
        <Check size={11} strokeWidth={3.5} />
      </span>
    </span>
  );
}

export function DrawerAccount({ close }: { close: () => void }) {
  const user = useContext(Session);
  return (
    <Link
      className="drawer-account"
      href={user ? (destinations[user.role] ?? "/account") : "/login"}
      onClick={close}
    >
      {user ? <Avatar name={user.name} /> : <UserRound size={22} />}
      <span>
        {user && <small>Signed in as {user.name}</small>}
        {user ? "Go to my account" : "Log in"}
      </span>
      <ArrowUpRight size={19} />
    </Link>
  );
}

export function AccountMenu({ compact = false }: { compact?: boolean }) {
  const user = useContext(Session);
  const path = usePathname();
  const ref = useRef<HTMLDetailsElement>(null);
  function close() {
    if (ref.current) ref.current.open = false;
  }
  useEffect(() => {
    close();
    function outside(event: Event) {
      if (!ref.current?.contains(event.target as Node)) close();
    }
    document.addEventListener("pointerdown", outside);
    document.addEventListener("focusin", outside);
    return () => {
      document.removeEventListener("pointerdown", outside);
      document.removeEventListener("focusin", outside);
    };
  }, [path]);
  if (!user)
    return compact ? null : user === undefined ? (
      <div className="member-placeholder" aria-hidden />
    ) : (
      <Link href="/login" className="btn btn-outline login-link">
        Log in
      </Link>
    );
  return (
    <details
      ref={ref}
      className="member-menu"
      name="site-dropdown"
      onKeyDown={(event) => {
        if (event.key === "Escape") {
          close();
          ref.current?.querySelector("summary")?.focus();
        }
      }}
    >
      <summary aria-label={`Account menu, signed in as ${user.name}`}>
        <Avatar name={user.name} />
        <span className="member-name">
          <small>Signed in</small>
          {user.name.trim().split(/\s+/)[0] || "Account"}
        </span>
        <ChevronDown size={15} aria-hidden />
      </summary>
      <div className="member-panel">
        <div>
          <small>Signed in as</small>
          <strong>{user.name}</strong>
        </div>
        {user.role !== "customer" && (
          <Link href={destinations[user.role] ?? "/account"} onClick={close}>
            <ArrowUpRight size={18} />
            My dashboard
          </Link>
        )}
        {sections.map(({ label, href, Icon }) => (
          <Link key={href} href={href} onClick={close}>
            <Icon size={18} />
            {label === "Overview" ? "My account" : label}
          </Link>
        ))}
        <LogoutButton />
      </div>
    </details>
  );
}
