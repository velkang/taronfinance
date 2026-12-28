import { readFileSync } from "node:fs";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { FooterCaveats } from "./components/FooterCaveats";
import { LEFT_HALF, LogoMark, RIGHT_HALF } from "./components/LogoMark";
import { TopBar } from "./components/TopBar";
import { mockStatus } from "./testFixtures";

const noop = () => undefined;

describe("Logo", () => {
  it("draws both halves and stays hidden from screen readers, since the name sits beside it", () => {
    const html = renderToStaticMarkup(<LogoMark />);
    expect(html).toContain(LEFT_HALF);
    expect(html).toContain(RIGHT_HALF);
    expect(html).toContain('aria-hidden="true"');
  });

  it("appears in the header and the footer", () => {
    const header = renderToStaticMarkup(
      <TopBar currentPath="/" walletAddress={null} connecting={false} onConnect={noop} onDisconnect={noop} />,
    );
    const footer = renderToStaticMarkup(<FooterCaveats status={mockStatus} />);
    for (const html of [header, footer]) expect(html).toContain(LEFT_HALF);
  });

  it("uses the same shape for the browser tab icon", () => {
    const icon = readFileSync("public/favicon.svg", "utf8");
    expect(icon).toContain(LEFT_HALF);
    expect(icon).toContain(RIGHT_HALF);
    const page = readFileSync("index.html", "utf8");
    expect(page).toContain('href="/favicon.svg"');
    expect(page).toContain('href="/apple-touch-icon.png"');
  });
});
