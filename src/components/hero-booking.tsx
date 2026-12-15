"use client";
import { useFieldValidation } from "./validated-field";

import { useState } from "react";
import Link from "next/link";
import { whatsappHref } from "@/lib/contact";
import { useRouter } from "next/navigation";
import {
  Camera,
  MapPin,
  CalendarDays,
  ArrowRight,
  Check,
  MessageCircle,
  ShieldCheck,
  ShoppingBag,
  Armchair,
} from "lucide-react";
import { Select } from "@/components/select";
import { toast } from "sonner";

const tabs = [
  {
    key: "load",
    name: "Mixed waste",
    Icon: ShoppingBag,
    description:
      "Tell us what needs to go, where you’re based and when you’d like it collected.",
    action: "Explore collection options",
  },
  {
    key: "items",
    name: "Bulky items",
    Icon: Armchair,
    description: "A sofa, a fridge, or a few things. Tell us what needs to go.",
    action: "Explore collection options",
  },
  {
    key: "photo-quote",
    name: "Photo estimate",
    Icon: Camera,
    description: "Not sure what you’ve got? Send us photos and we’ll quote.",
    action: "Get a photo quote",
  },
];

export function HeroBooking() {
  const [tab, setTab] = useState("load");
  const { bindings, error: postcodeError } = useFieldValidation();
  const [postcode, setPostcode] = useState("");
  const [date, setDate] = useState("");
  const [busy, setBusy] = useState(false);
  const router = useRouter();
  const active = tabs.find((item) => item.key === tab)!;

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    try {
      const response = await fetch(
        `/api/postcodes/lookup?postcode=${encodeURIComponent(postcode.trim())}`,
      );
      const location = await response.json();
      if (!response.ok)
        throw new Error(location.error || "Unable to check postcode");
      setPostcode(location.postcode);
      sessionStorage.setItem(
        "wwp_booking_start",
        JSON.stringify({ postcode: location.postcode, date }),
      );
      router.push(`/book/${tab}`);
    } catch (error) {
      toast.error(
        error instanceof Error
          ? error.message
          : "Unable to check postcode. Please try again.",
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="booking-widget">
      <h2 className="booking-widget-title">Book a collection</h2>
      <div className="booking-tabs" aria-label="Choose collection type">
        {tabs.map(({ key, name, Icon }) => (
          <button
            key={key}
            type="button"
            aria-pressed={tab === key}
            disabled={busy}
            onClick={() => setTab(key)}
          >
            <span className="booking-tab-art">
              <Icon size={30} strokeWidth={1.6} aria-hidden="true" />
            </span>
            <span>{name}</span>
            {tab === key && (
              <span className="booking-tab-check" aria-hidden="true">
                <Check size={12} strokeWidth={3} />
              </span>
            )}
          </button>
        ))}
      </div>
      <form
        className={`booking-panel ${tab === "photo-quote" ? "booking-photo-panel" : ""}`}
        onSubmit={submit}
      >
        <p key={tab} className="booking-description">
          {active.description}
        </p>
        {tab === "photo-quote" ? (
          <div className="booking-photo-actions">
            <Link
              href="/book/photo-quote"
              className="btn btn-primary booking-photo-upload"
            >
              <Camera size={22} aria-hidden="true" /> Upload photos
            </Link>
            <a
              href={whatsappHref}
              className="booking-photo-whatsapp"
              target={whatsappHref.startsWith("https:") ? "_blank" : undefined}
              rel={
                whatsappHref.startsWith("https:")
                  ? "noopener noreferrer"
                  : undefined
              }
            >
              <MessageCircle size={20} aria-hidden="true" />
              {whatsappHref.startsWith("https:")
                ? "or send them on WhatsApp"
                : "or talk to our team"}
            </a>
          </div>
        ) : (
          <div className="booking-fields">
            <div>
              <div className="input-with-icon">
                <MapPin aria-hidden="true" />
                <input
                  {...bindings}
                  id="hero-postcode"
                  aria-label="UK postcode"
                  required
                  autoComplete="postal-code"
                  className="input"
                  disabled={busy}
                  value={postcode}
                  onChange={(e) => setPostcode(e.target.value)}
                  placeholder="Collection postcode"
                  maxLength={10}
                />
              </div>
              {postcodeError}
            </div>
            <div className="booking-date">
              <CalendarDays aria-hidden="true" />
              <div>
                <label htmlFor="hero-date">Preferred collection day</label>
                <Select
                  id="hero-date"
                  variant="plain"
                  disabled={busy}
                  value={date}
                  onValueChange={setDate}
                  options={[
                    { value: "", label: "As soon as possible" },
                    ...[
                      { days: 1, label: "Tomorrow" },
                      { days: 3, label: "In the next few days" },
                      { days: 7, label: "In a week or more" },
                    ].map(({ days, label }) => {
                      const day = new Date();
                      day.setDate(day.getDate() + days);
                      return { value: day.toLocaleDateString("en-CA"), label };
                    }),
                  ]}
                />
              </div>
            </div>
            <button
              type="submit"
              className="btn btn-primary booking-submit"
              disabled={busy}
              aria-busy={busy}
            >
              {busy ? "Checking postcode…" : active.action}
              <ArrowRight size={19} />
            </button>
          </div>
        )}
        {tab === "photo-quote" ? (
          <p className="booking-photo-reassurance">
            <ShieldCheck size={18} aria-hidden="true" />
            <span>
              Clear quotes <span aria-hidden="true">·</span> No obligation{" "}
              <span aria-hidden="true">·</span> Responsible disposal
            </span>
          </p>
        ) : (
          <p className="booking-reassurance">
            <Check size={15} aria-hidden="true" />
            <span>No payment until checkout</span>
            <span aria-hidden="true">·</span>
            <span>Find your address by postcode</span>
          </p>
        )}
      </form>
    </div>
  );
}
