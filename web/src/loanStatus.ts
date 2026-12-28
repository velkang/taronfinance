import type { Tone } from "./gates";

export interface LoanResult {
  word: "Yes" | "No" | "Not yet";
  tone: Tone;
  sentence: string;
  detail: string;
}

/** TaronError codes meaning "price data is missing or too old", not "something looks wrong". */
const WAITING_CODES: ReadonlySet<number> = new Set([6, 8, 9, 18]);

/** TaronError code → plain reason. Codes are defined in contracts/taron_guard/src/lib.rs. */
const PLAIN_REASONS: Readonly<Record<number, string>> = {
  2: "This token hasn't been checked yet.",
  3: "We couldn't find this token's code to check it.",
  4: "The token's code has changed since we last checked it.",
  5: "The token's code doesn't handle invalid transfers safely.",
  7: "There are not enough real buyers for this token.",
  10: "There are not enough real buyers for this token.",
  11: "The price doesn't match our other source.",
  13: "The tokens handed over aren't worth enough for this loan.",
  14: "We couldn't confirm that the token's code is safe.",
  15: "This token isn't set up for loans.",
  16: "All loans are paused right now.",
  17: "Loans against this token are paused right now.",
  20: "The price doesn't match our other source.",
  21: "The token's code doesn't handle invalid transfers the way we expect.",
};

export function isWaitingCode(code: number): boolean {
  return WAITING_CODES.has(code);
}

export function plainReason(code: number): string {
  if (isWaitingCode(code)) {
    return "Our price data is too old to trust, so loans are paused. That's the safe choice.";
  }
  return PLAIN_REASONS[code] ?? `One of the safety checks didn't pass (code ${code}).`;
}

/** The plain answer for a TaronError code, or for an approved loan when the code is null. */
export function loanResult(code: number | null): LoanResult {
  if (code === null) {
    return { word: "Yes", tone: "pass", sentence: "The loan would go through.", detail: "Every check passed." };
  }
  if (isWaitingCode(code)) {
    return { word: "Not yet", tone: "warn", sentence: "Waiting for fresh prices.", detail: plainReason(code) };
  }
  return { word: "No", tone: "fail", sentence: "The loan would be refused.", detail: plainReason(code) };
}
