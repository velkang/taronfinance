interface PageHeaderProps {
  title: string;
  lead: string;
  badge?: string;
}

export function PageHeader({ title, lead, badge }: PageHeaderProps) {
  return (
    <section className="page-header-band">
      <div className="container page-header-inner">
        <div>
          <h1 className="page-header-title">{title}</h1>
          <p className="page-header-lead">{lead}</p>
        </div>
        {badge && <span className="badge badge-dark-pass">{badge}</span>}
      </div>
    </section>
  );
}
