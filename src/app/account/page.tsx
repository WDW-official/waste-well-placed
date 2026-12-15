import { AccountUpdates } from "@/components/account-updates";
import { CustomerBookings } from "@/components/customer-bookings";
import Link from "next/link";
import { getSession } from "@/lib/auth";
import { ArrowRight, ChevronRight, FileText, UserRound } from "lucide-react";
import { redirect } from "next/navigation";

export default async function Account() {
  const user = await getSession();
  if (!user) redirect("/login");
  return (
    <>
      <section className="welcome-collection">
        <div>
          <p>My account</p>
          <h1>Hello, {user.name.trim().split(/\s+/)[0] || "there"}</h1>
          <Link className="btn btn-primary" href="/book">
            Book a collection <ArrowRight size={18} />
          </Link>
        </div>
        <svg aria-hidden viewBox="0 0 390 190" fill="none">
          <circle cx="245" cy="100" r="85" fill="#086653" />
          <path
            d="M22 156V94l39-31 39 31v62m-65-48h15v18H35zm41 0h15v18H76zm223 48V73l32-26 34 26v83m-51-72h12v18h-12zm25 0h12v18h-12zM14 157h365"
            stroke="#49a38c"
            strokeWidth="2.5"
            strokeLinejoin="round"
          />
          <path
            d="M115 32v22m-11-11h22m174-28v16m-8-8h16M72 41h9M76 36v10"
            stroke="#94f5bd"
            strokeWidth="3"
            strokeLinecap="round"
          />
          <ellipse cx="204" cy="159" rx="126" ry="9" fill="#002e26" />
          <rect x="91" y="61" width="141" height="82" rx="10" fill="#00eb80" />
          <path d="M235 77h35q8 0 13 7l24 32v26h-72Z" fill="#f2f8e8" />
          <path d="M246 87h24l21 28h-45z" fill="#075545" />
          <path d="M87 140h224v9H87z" fill="#9be9bb" />
          <path
            d="M245 122h12"
            stroke="#075545"
            strokeWidth="4"
            strokeLinecap="round"
          />
          <path d="M303 122h5v11h-5z" fill="#f9c349" />
          {[128, 270].map((x) => (
            <g key={x}>
              <circle cx={x} cy="147" r="17" fill="#032f29" />
              <circle cx={x} cy="147" r="8" fill="#e6fff4" />
            </g>
          ))}
          <path
            d="M147 117c-12-23 10-35 39-35 1 27-14 44-36 37l22-23-30 27"
            fill="#005340"
            stroke="#005340"
            strokeWidth="3"
            strokeLinejoin="round"
          />
          <path
            d="M149 117l22-20"
            stroke="#00eb80"
            strokeWidth="3"
            strokeLinecap="round"
          />
        </svg>
      </section>
      <div className="account-section-heading">
        <h2>Recent bookings</h2>
        <Link href="/account/bookings">
          View all <ArrowRight size={16} />
        </Link>
      </div>
      <CustomerBookings userId={user.id} recent />
      <div className="account-shortcuts">
        <Link href="/account/documents">
          <span className="account-symbol">
            <FileText size={21} />
          </span>
          <div>
            <strong>Documents</strong>
            <p>Download collection records</p>
          </div>
          <ChevronRight size={18} />
        </Link>
        <Link href="/account/profile">
          <span className="account-symbol">
            <UserRound size={21} />
          </span>
          <div>
            <strong>Profile</strong>
            <p>Update your contact details</p>
          </div>
          <ChevronRight size={18} />
        </Link>
      </div>
      <AccountUpdates />
    </>
  );
}
