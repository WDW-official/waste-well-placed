import Link from "next/link";
import Image from "next/image";
import { Check } from "lucide-react";
import { AccountMenu } from "./account-menu";
import { BackLink, type BackDestination } from "./back-link";

export function BookingShell({
  step,
  previous,
  children,
  title,
  desc,
}: {
  step: 0 | 1 | 2 | 3;
  previous?: BackDestination;
  children: React.ReactNode;
  title: string;
  desc?: string;
}) {
  const steps = [
    "Select your waste",
    "Build your quote",
    "Choose a time",
    "Review & pay",
  ];
  const back =
    previous ??
    [
      { href: "/book", label: "Booking options" },
      { href: "/book/load", label: "Load size" },
      { href: "/book/details", label: "Collection details" },
      { href: "/book/schedule", label: "Collection time" },
    ][step];
  return (
    <div className="booking-page">
      <header className="booking-header">
        <div className="booking-header-inner">
          <BackLink {...back} compact />
          <span>{steps[step] || "Photo quote"}</span>
          <div className="booking-identity">
            <Link
              href="/"
              className="booking-wordmark"
              aria-label="Waste Well Placed home"
            >
              <Image
                src="/images/wwp-wordmark.webp"
                unoptimized
                alt="Waste Well Placed"
                width={1448}
                height={1086}
              />
            </Link>
            <AccountMenu compact />
          </div>
        </div>
        <div
          className="booking-progress"
          role="progressbar"
          aria-label="Booking progress"
          aria-valuemin={0}
          aria-valuemax={4}
          aria-valuenow={step + 1}
        >
          <span style={{ width: `${(step + 1) * 25}%` }} />
        </div>
      </header>
      <div className="container booking-container">
        <nav className="booking-stepper" aria-label="Booking steps">
          {steps.map((name, i) => (
            <span
              key={name}
              aria-current={step === i ? "step" : undefined}
              className={step >= i ? "is-complete" : ""}
            >
              <span>{step > i ? <Check size={12} /> : i + 1}</span>
              {name}
            </span>
          ))}
        </nav>
        <div className="booking-page-title">
          {/* <span className="eyebrow">YOUR NEXT FRESH START</span> */}
          <h1>{title}</h1>
          {desc && <p>{desc}</p>}
        </div>
        {children}
        <div className="booking-bottom-note">
          <span>
            <Check size={15} />
            Your details stay saved as you go
          </span>
          <Link href="/contact">Need a hand?</Link>
        </div>
      </div>
    </div>
  );
}
