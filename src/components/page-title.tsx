import { BackLink, type BackDestination } from "@/components/back-link";
export function PageTitle({
  eyebrow,
  title,
  back,
  desc,
  contentClassName = "container",
}: {
  eyebrow?: string;
  title: string;
  back?: BackDestination;
  desc?: string;
  contentClassName?: string;
}) {
  return (
    <section className="bg-[#f0fae9] py-16">
      <div className={contentClassName}>
        {back && (
          <div className="mb-3">
            <BackLink {...back} />
          </div>
        )}
        {eyebrow && <span className="badge mb-4">{eyebrow.toUpperCase()}</span>}
        <h1 className="heading max-w-4xl">{title}</h1>
        {desc && <p className="muted text-lg max-w-2xl mt-5">{desc}</p>}
      </div>
    </section>
  );
}
