import { useCallback, useEffect, useState, type AnchorHTMLAttributes, type MouseEvent } from "react";

export const APP_ROUTES = [
  { path: "/", label: "Home", title: "Taron Finance — Atomic Collateral Safety Guard for Stellar Soroban" },
  { path: "/safety", label: "Safety Check", title: "Safety Check — Taron Finance" },
  { path: "/proofs", label: "Onchain Proofs", title: "Onchain Proofs — Taron Finance" },
  { path: "/market-depth", label: "Market Depth", title: "Market Depth — Taron Finance" },
  { path: "/integrate", label: "Integrate", title: "Integrate & Simulator — Taron Finance" },
] as const;

export type RoutePath = (typeof APP_ROUTES)[number]["path"];

function normalizePath(raw: string): string {
  const cleaned = raw.replace(/\/+$/, "");
  return cleaned === "" ? "/" : cleaned;
}

export function getCurrentPath(): string {
  if (typeof window === "undefined") return "/";
  return normalizePath(window.location.pathname);
}

export function navigate(to: string): void {
  if (typeof window === "undefined") return;
  const target = normalizePath(to);
  if (normalizePath(window.location.pathname) === target) {
    window.scrollTo({ top: 0, behavior: "smooth" });
    return;
  }
  window.history.pushState({}, "", target);
  window.dispatchEvent(new PopStateEvent("popstate"));
}

export function useRoute() {
  const [path, setPath] = useState<string>(getCurrentPath);

  useEffect(() => {
    const sync = () => {
      const next = getCurrentPath();
      setPath(next);
      const match = APP_ROUTES.find((r) => r.path === next);
      document.title = match ? match.title : "Page Not Found — Taron Finance";
      window.scrollTo({ top: 0, behavior: "auto" });
    };
    window.addEventListener("popstate", sync);
    const match = APP_ROUTES.find((r) => r.path === getCurrentPath());
    if (match) document.title = match.title;
    return () => window.removeEventListener("popstate", sync);
  }, []);

  const go = useCallback((to: string) => {
    navigate(to);
  }, []);

  return { path, navigate: go };
}

interface LinkProps extends AnchorHTMLAttributes<HTMLAnchorElement> {
  to: string;
}

export function Link({ to, onClick, children, ...rest }: LinkProps) {
  function handleClick(e: MouseEvent<HTMLAnchorElement>) {
    onClick?.(e);
    if (
      e.defaultPrevented ||
      e.button !== 0 ||
      e.metaKey ||
      e.ctrlKey ||
      e.shiftKey ||
      e.altKey ||
      rest.target === "_blank"
    ) {
      return;
    }
    e.preventDefault();
    navigate(to);
  }

  return (
    <a href={to} onClick={handleClick} {...rest}>
      {children}
    </a>
  );
}
