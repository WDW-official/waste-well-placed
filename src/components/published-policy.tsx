"use client";
import { useEffect, useState } from "react";
export function PublishedPolicy({
  kind,
  children,
}: {
  kind: "privacyText" | "termsText";
  children: React.ReactNode;
}) {
  const [text, setText] = useState<string | null>(null);
  useEffect(() => {
    let cancelled = false;
    fetch("/api/company")
      .then((response) => response.json())
      .then((data) => {
        if (cancelled) return;
        const policy = data.company?.[kind];
        const cancellation = data.company?.cancellationPolicy;
        setText(
          kind === "termsText" &&
            policy &&
            cancellation &&
            !policy.includes(cancellation)
            ? [
                policy,
                "Cancellation, rescheduling and refunds",
                cancellation,
              ].join("\n\n")
            : (policy ?? null),
        );
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [kind]);
  return text ? (
    <article className="article section px-6 whitespace-pre-line">
      {text}
    </article>
  ) : (
    children
  );
}
