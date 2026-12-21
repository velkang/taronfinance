import type { ReactNode } from "react";
import { shortAddr } from "../api";
import type { Tone } from "../gates";

const EXPLORER_CONTRACT = "https://stellar.expert/explorer/testnet/contract";

interface StampProps {
  tone: Tone | "info" | "synthetic";
  children: ReactNode;
  wrap?: boolean;
  testId?: string;
}

/** Square status label. Honesty badges use this and are never hidden behind tooltips. */
export function Stamp({ tone, children, wrap = false, testId }: StampProps) {
  return (
    <span className={`stamp stamp-${tone}${wrap ? " stamp-wrap" : ""}`} data-testid={testId}>
      {children}
    </span>
  );
}

interface ExtLinkProps {
  href: string;
  children: ReactNode;
  mono?: boolean;
}

export function ExtLink({ href, children, mono = false }: ExtLinkProps) {
  return (
    <a href={href} target="_blank" rel="noreferrer" className={`ext${mono ? " mono" : ""}`}>
      {children}
      <span className="ext-arrow" aria-hidden="true">↗</span>
    </a>
  );
}

export function ContractLink({ id, head = 6, tail = 4 }: { id: string; head?: number; tail?: number }) {
  return (
    <ExtLink href={`${EXPLORER_CONTRACT}/${id}`} mono>
      {shortAddr(id, head, tail)}
    </ExtLink>
  );
}

export function contractUrl(id: string): string {
  return `${EXPLORER_CONTRACT}/${id}`;
}

interface PanelProps {
  index?: string;
  title: string;
  kicker?: string;
  aside?: ReactNode;
  id?: string;
  children: ReactNode;
}

/** Numbered instrument card: the frame every D8 panel and console section uses. */
export function Panel({ index, title, kicker, aside, id, children }: PanelProps) {
  const headingId = id ? `${id}-title` : undefined;
  return (
    <section className="panel" id={id} aria-labelledby={headingId}>
      <header className="panel-head">
        <div className="panel-heading">
          {index && <span className="panel-index">{index}</span>}
          <div>
            {kicker && <div className="kicker">{kicker}</div>}
            <h2 className="panel-title" id={headingId}>{title}</h2>
          </div>
        </div>
        {aside && <div className="panel-aside">{aside}</div>}
      </header>
      <div className="panel-body">{children}</div>
    </section>
  );
}
