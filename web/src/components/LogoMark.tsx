export const LEFT_HALF = "M6 8H30.5V56H21V22H6Z";
export const RIGHT_HALF = "M33.5 8H58V22H43V56H33.5Z";

/** Two halves make one T: the token check and the price check. The left half follows the text color. */
export function LogoMark() {
  return (
    <svg className="brand-mark" viewBox="6 6 52 52" aria-hidden="true">
      <path d={LEFT_HALF} fill="currentColor" />
      <path d={RIGHT_HALF} fill="var(--green)" />
    </svg>
  );
}
