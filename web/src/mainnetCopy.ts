import type { MainnetReason, MainnetVerdict } from "./api";
import type { Tone } from "./gates";

export const VERDICT_COPY: Readonly<Record<MainnetVerdict, { word: string; tone: Tone }>> = {
  yes: { word: "Yes", tone: "pass" },
  partial: { word: "Partly checked", tone: "warn" },
  no: { word: "No", tone: "fail" },
  unavailable: { word: "Unavailable", tone: "pending" },
};

export const REASON_COPY: Readonly<Record<MainnetReason, string>> = {
  ok: "Every check passed.",
  same_source:
    "It has enough real buyers. But our price for it comes from the same exchange as the buyers, so we can't double-check it.",
  token_unsafe: "The token's code doesn't handle invalid transfers the way we expect.",
  no_buyers: "We found no real buyers near the current price on Stellar's own exchange. There may be other ways to sell it.",
  thin: "Too few real buyers on Stellar's own exchange. We look for at least $25,000.",
  price_mismatch: "The price doesn't match our other source.",
  token_unknown: "We couldn't finish testing the token's code. Please try again shortly.",
  book_missing: "We couldn't read the buyers for this token. Please try again shortly.",
  price_missing: "We couldn't get a recent price to compare with. Please try again shortly.",
};

export const TOKEN_ABOUT: Readonly<Record<string, string>> = {
  XLM: "Stellar's own coin",
  EURC: "A digital euro from Circle",
  USTRY: "The token used in the YieldBlox attack",
  AQUA: "The token of the Aquarius exchange",
  USPC: "Used in the lending market we'd like to protect first",
};
