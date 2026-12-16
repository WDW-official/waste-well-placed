import { BackLink, type BackDestination } from "@/components/back-link";
import Link from "next/link";
import Image from "next/image";
export function PlatformShell({
  title,
  back,
  subtitle,
  links = [],
  children,
}: {
  title: string;
  back?: BackDestination;
  subtitle?: string;
  links?: { name: string; href: string }[];
  children: React.ReactNode;
}) {
  return (
    <div className="platform-shell">
      <div className="platform-header">
        <Link href="/" className="platform-brand">
          <Image
            className="platform-brand-logo"
            src="https://res.cloudinary.com/cfgipbsv/image/upload/v1794313846/Waste_Well_Placed_Logo.png"
            alt="Waste Well Placed"
            width={1448}
            height={1086}
          />
        </Link>
        {back && <BackLink {...back} />}
      </div>
      <div className="platform-container">
        <div className="platform-heading">
          <span className="eyebrow">WASTE, WELL PLACED</span>
          <h1>{title}</h1>
          {subtitle && <p>{subtitle}</p>}
        </div>
        {!!links.length && (
          <nav className="platform-nav" aria-label="Workspace navigation">
            {links.map((link) => (
              <Link key={link.href} href={link.href}>
                {link.name}
              </Link>
            ))}
          </nav>
        )}
        {children}
      </div>
    </div>
  );
}
