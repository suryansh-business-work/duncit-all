/**
 * The pure half of the onboarding bot step: numbered menus and matching what a
 * person typed back against them. A reply may be the number ("2"), the option
 * itself ("venue", "Venue owner"), or the option's code ("ECOMM") — in English,
 * Hindi or Hinglish digits and words alike, since the number always works.
 */

export interface MenuOption {
  /** What the step stores when this option is picked. */
  value: string;
  /** What the person reads. */
  label: string;
  /** Extra words that also pick it (a kind's code, a date's ISO form). */
  aliases?: string[];
}

/** Devanagari digits read as the digits they are. */
const DEVANAGARI_ZERO = 0x0966;
const toAsciiDigits = (text: string): string =>
  text.replaceAll(/[०-९]/g, (digit) => String((digit.codePointAt(0) ?? DEVANAGARI_ZERO) - DEVANAGARI_ZERO));

const normal = (text: string): string =>
  toAsciiDigits(text)
    .toLowerCase()
    .replaceAll(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();

/** "1. Host\n2. Venue" — the list the person answers with a number. */
export function menuText(options: readonly MenuOption[]): string {
  return options.map((option, index) => `${index + 1}. ${option.label}`).join('\n');
}

/** The option a reply picks, or null. A number wins; then an exact label or alias; then a single containing match. */
export function pickOption(reply: string, options: readonly MenuOption[]): MenuOption | null {
  const text = normal(reply);
  if (!text) return null;
  const number = /^\d{1,3}$/.test(text) ? Number(text) : Number.NaN;
  if (Number.isInteger(number)) return options[number - 1] ?? null;
  const exact = options.find((option) => [option.label, option.value, ...(option.aliases ?? [])].some((word) => normal(word) === text));
  if (exact) return exact;
  const partial = options.filter((option) =>
    [option.label, ...(option.aliases ?? [])]
      .map(normal)
      .filter(Boolean)
      .some((word) => word.includes(text) || text.includes(word))
  );
  return partial.length === 1 ? partial[0] : null;
}

/** Splits a WhatsApp sender ("919876543210") into the extension and number a booking stores. */
export function splitWhatsappNumber(digits: string): { phone_extension: string; phone_number: string } {
  const clean = digits.replaceAll(/\D/g, '');
  const LOCAL = 10;
  if (clean.length <= LOCAL) return { phone_extension: '+91', phone_number: clean };
  return { phone_extension: `+${clean.slice(0, clean.length - LOCAL)}`, phone_number: clean.slice(-LOCAL) };
}
