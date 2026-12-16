export function AdminPage({
  title,
  children,
  action,
}: {
  title: string;
  children: React.ReactNode;
  action?: React.ReactNode;
}) {
  return (
    <section className="admin-page">
      <header className="admin-page-heading">
        <span className="eyebrow">OPERATIONS WORKSPACE</span>
        {action ? (
          <div className="flex items-center justify-between gap-2">
            <h1>{title}</h1>
            {action}
          </div>
        ) : (
          <h1>{title}</h1>
        )}
      </header>
      {children}
    </section>
  );
}
