import { useCallback, useEffect, useState, type AnchorHTMLAttributes, type MouseEvent } from "react";

export const APP_ROUTES = [
  { path: "/", label: "Home", title: "TaronFi — Safety checks for crypto loans" },
  { path: "/safety", label: "Safety Check", title: "Safety Check — Taron Finance" },
  { path: "/proofs", label: "Onchain Proofs", title: "Onchain Proofs — Taron Finance" },
  { path: "/market-depth", label: "Live prices", title: "Live prices — Taron Finance" },
  { path: "/mainnet", label: "Real network", title: "Real network preview — Taron Finance" },
  { path: "/integrate", label: "Try it", title: "Try a test loan — Taron Finance" },
  { path: "/developers", label: "For developers", title: "For developers — Taron Finance" },
  { path: "/developers/depth", label: "Live depth", title: "Live depth — Taron Finance" },
  { path: "/developers/code", label: "Integration code", title: "Integration code — Taron Finance" },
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

/** Splits "/#section" into the page path and the section id. */
export function splitTarget(to: string): { path: string; hash: string } {
  const [rawPath, hash = ""] = to.split("#");
  return { path: normalizePath(rawPath), hash };
}

/** Scrolls to the section named in the URL, or to the top. Waits a frame so a new page can render. */
function scrollToLocation(): void {
  const id = window.location.hash.slice(1);
  if (!id) {
    window.scrollTo({ top: 0, behavior: "auto" });
    return;
  }
  window.requestAnimationFrame(() => document.getElementById(id)?.scrollIntoView());
}

export function navigate(to: string): void {
  if (typeof window === "undefined") return;
  const { path, hash } = splitTarget(to);
  const target = hash ? `${path}#${hash}` : path;
  const { pathname, hash: currentHash } = window.location;
  if (normalizePath(pathname) + currentHash === target) {
    scrollToLocation();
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
      scrollToLocation();
    };
    window.addEventListener("popstate", sync);
    const match = APP_ROUTES.find((r) => r.path === getCurrentPath());
    if (match) document.title = match.title;
    if (window.location.hash) scrollToLocation();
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
