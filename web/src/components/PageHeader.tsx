import type { ReactNode } from "react";

interface PageHeaderProps {
  title: string;
  lead: ReactNode;
}

export function PageHeader({ title, lead }: PageHeaderProps) {
  return (
    <div className="page-head">
      <h1 className="page-title">{title}</h1>
      <p className="page-lead">{lead}</p>
    </div>
  );
}
