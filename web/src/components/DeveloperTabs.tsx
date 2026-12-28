import { DEVELOPER_TABS, REPO_URL } from "../developerTabs";
import { Link } from "../router";

/** Links rather than ARIA tabs, because every tab is a page with its own address. */
export function DeveloperTabs({ current }: { current: string }) {
  return (
    <nav className="dev-tabs" aria-label="Developer sections">
      {DEVELOPER_TABS.map((t) => (
        <Link
          key={t.path}
          to={t.path}
          className={`btn ${t.path === current ? "btn-primary" : "btn-ghost"}`}
          aria-current={t.path === current ? "page" : undefined}
        >
          {t.label}
        </Link>
      ))}
      <a href={REPO_URL} target="_blank" rel="noreferrer" className="btn btn-ghost">
        GitHub <span aria-hidden="true">↗</span>
      </a>
    </nav>
  );
}
