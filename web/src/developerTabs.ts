/** Each tab has its own address, so refresh, back and shared links keep working. */
export const DEVELOPER_TABS = [
  { path: "/developers", label: "Overview" },
  { path: "/safety", label: "Full safety results" },
  { path: "/proofs", label: "Onchain proofs" },
  { path: "/developers/depth", label: "Live depth" },
  { path: "/developers/code", label: "Integration code" },
] as const;

export type DeveloperPath = (typeof DEVELOPER_TABS)[number]["path"];

export const REPO_URL = "https://github.com/velkang/taronfinance";

export function isDeveloperPath(path: string): path is DeveloperPath {
  return DEVELOPER_TABS.some((t) => t.path === path);
}
