import type { ReactNode } from "react";

interface PageHeaderProps {
  crumb: string;
  title: string;
  lead: ReactNode;
  badge?: ReactNode;
}

export function PageHeader({ crumb, title, lead, badge }: PageHeaderProps) {
  return (
    <div className="page-head">
      <div className="crumb mono">TARONFI / {crumb}</div>
      <div className="page-head-row">
        <h1 className="page-title">{title}</h1>
        {badge}
      </div>
      <p className="page-lead">{lead}</p>
    </div>
  );
}
