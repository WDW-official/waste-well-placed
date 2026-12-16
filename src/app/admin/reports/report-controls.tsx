"use client";

import { ChevronDown, SlidersHorizontal } from "lucide-react";
import { useLayoutEffect, useRef, useState, type ReactNode } from "react";

export function ReportTabs({
  active,
  children,
}: {
  active: string;
  children: ReactNode;
}) {
  const rail = useRef<HTMLElement>(null);
  useLayoutEffect(() => {
    const nav = rail.current!;
    const tab = nav.querySelector<HTMLElement>('[aria-current="page"]')!;
    const showOverflow = () => {
      nav.style.setProperty("--fade-left", nav.scrollLeft > 1 ? "24px" : "0px");
      nav.style.setProperty(
        "--fade-right",
        nav.scrollWidth - nav.clientWidth - nav.scrollLeft > 1 ? "24px" : "0px",
      );
    };
    const position = () => {
      showOverflow();
      nav.style.setProperty("--tab-left", tab.offsetLeft + "px");
      nav.style.setProperty("--tab-width", tab.offsetWidth + "px");
      nav.scrollTo({
        left: tab.offsetLeft + (tab.offsetWidth - nav.clientWidth) / 2,
      });
    };
    nav.addEventListener("scroll", showOverflow);
    position();
    const observer = new ResizeObserver(position);
    observer.observe(nav);
    observer.observe(tab);
    return () => {
      nav.removeEventListener("scroll", showOverflow);
      observer.disconnect();
    };
  }, [active]);
  return (
    <nav ref={rail} aria-label="Report type">
      {children}
    </nav>
  );
}

export function ReportFilters({
  summary,
  invalid,
  children,
}: {
  summary: string;
  invalid: boolean;
  children: ReactNode;
}) {
  const [open, setOpen] = useState(invalid);
  return (
    <section
      className="platform-card report-controls"
      aria-label="Report filters"
    >
      <button
        className="report-toggle"
        type="button"
        aria-expanded={open}
        aria-controls="report-options"
        onClick={() => setOpen(!open)}
      >
        <SlidersHorizontal size={17} aria-hidden="true" />
        Filters
        <span>{summary}</span>
        <ChevronDown size={17} aria-hidden="true" />
      </button>
      <div id="report-options">{children}</div>
    </section>
  );
}
