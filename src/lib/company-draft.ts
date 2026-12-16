// Owner review only. These suggestions must never be used as public policy fallbacks.
export const examplePhone = "+442079460123";
export const companyDraft = {
  phone: examplePhone,
  legalName: "Waste Well Placed Limited",
  address: "3rd Floor, 86–90 Paul Street, London, EC2A 4NE, United Kingdom",
  companyNumber: "16745107",
  carrierNumber: "CBDU604057",
  email: "info@wastewellplaced.co.uk",
  cancellationPolicy: `How to cancel or change a collection

Open Bookings in your account, select your collection and choose Change your booking. You can also contact us using the details on our website. Give your booking reference, collection address and the change you need. If you want to cancel, tell us clearly. You do not need to give a reason to exercise a statutory cancellation right.

Changing your appointment

Please contact us as soon as possible. A new time depends on availability. Keep your original appointment until we confirm the replacement. We will explain any price difference and ask for your agreement before making the change.

Consumer cancellation rights

Where the statutory cooling-off period applies to a service booked online, you can cancel within 14 days after the day the contract was made. If you expressly ask us to start during that period and then cancel, you may have to pay a proportionate amount for work already carried out where the law permits. You only lose this right on full performance if the required express request and acknowledgement were given.

Refunds

We review requests and explain the calculation of any refund. A statutory cancellation takes effect when you give valid notice, regardless of when we review it. Where the statutory 14-day refund deadline applies, we reimburse you within 14 days of being told of your cancellation, using the original payment method unless you agree otherwise. If we cannot fulfil your booking, we will offer an alternative date or refund the service we could not provide. Your statutory rights are unaffected.`,

  privacyText: `Who handles your information

Waste Well Placed Limited is responsible for the personal information described here. To ask a privacy question or exercise your rights, use the contact form on our website or write to our registered office at 3rd Floor, 86–90 Paul Street, London, EC2A 4NE, United Kingdom.

Customers and enquiries

We use your name, contact details, collection address, access instructions, waste description and any photos you supply to respond to enquiries, prepare quotes and carry out collections. We also use appointment details, payment references, messages, collection evidence and refund records to manage your booking. Please avoid including people or unrelated personal documents in photos.

Drivers

We use application details, identity documents, driving entitlement, vehicle and insurance records, waste carrier authorisations, availability and supporting evidence to assess applications and manage work. Authorised reviewers check applications. We use assignment, collection, disposal and payment records to verify completed work and administer settlements.

Why we use this information

We use information to take steps you request before entering a contract and to perform our contracts. We keep records needed to meet applicable accounting and waste management duties. We also have legitimate interests in protecting accounts, preventing fraud, resolving disputes and checking service quality. We consider the effect on your rights when relying on those interests. We ask for consent where required. You can withdraw consent at any time.

Who receives information

An assigned driver receives the details needed for the collection. We use service providers for hosting, database storage, file storage, email and payment processing, including Stripe. We may share relevant records with receiving facilities, professional advisers and public authorities where necessary and lawful. We do not store full payment card numbers.

Storage and retention

We use cookies to keep you signed in and browser storage to remember booking progress. We keep information for as long as needed for the purpose it was collected for, taking account of active bookings, application reviews, legal recordkeeping duties and outstanding disputes. Different types of records may have different retention periods.

Your choices

You can ask for access to your information or correction of inaccurate details. Depending on the circumstances, you can request deletion, restriction or transfer of your information, or object to its use. If you are unhappy with our response, you can complain to the Information Commissioner’s Office at ico.org.uk.`,

  termsText: `Our service

Waste Well Placed Limited provides waste collection services in supported areas. These terms apply to bookings through our website. Contact us through the website if you need help with a quote, booking or complaint.

Quotes and bookings

Tell us what needs collecting, the quantity, the address and any access restrictions. Include stairs, parking constraints, long carries and items requiring special handling. A quote request or temporary slot reservation does not confirm a collection. Check your booking confirmation for the agreed service, price and collection window.

Prices and payment

Prices are in pounds sterling. Review the total, including selected extras and applicable taxes, before paying. Online payments are processed by Stripe. If the load or access differs from the booking, we will explain any changes to the service or price and seek your agreement before doing additional work.

Safe collection

You must have authority to dispose of the items. Make sure we can reach them safely and tell us about any hazards. Do not include asbestos, chemicals, hazardous materials or other restricted waste in a standard booking. Contact us before booking if you are unsure. We may decline unsafe work or items we are not authorised to collect.

Changes and problems

See our cancellation, rescheduling and refund policy for how to change or cancel a booking. If something goes wrong, send your booking reference and a description of the problem through our contact form. We will investigate and explain the next steps. Nothing in these terms limits your statutory rights or excludes liability that cannot lawfully be excluded.`,
};

export function prepareCompanyDraft(saved: Record<string, unknown> | null) {
  if (saved?.approved) return saved;
  return fillCompanyBlanks({ ...saved, approved: false });
}

export function fillCompanyBlanks(values: Record<string, unknown>) {
  const draft = { ...values };
  for (const [key, value] of Object.entries(companyDraft)) {
    if (!String(draft[key] ?? "").trim()) draft[key] = value;
  }
  return draft;
}
