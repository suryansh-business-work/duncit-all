/**
 * Which known WhatsApp failure a provider's code or sentence is.
 *
 * Meta publishes its Cloud API error codes; AiSensy relays some by number and
 * some only as its own sentence. This names the code either way, so the
 * console can show a translated explanation (`whatsappDelivery.failures.c<code>`)
 * beside the provider's own words. It never replaces those words, and a
 * failure it does not recognise resolves to '' — shown as the raw reason only.
 */

interface KnownFailure {
  code: string;
  /** Lower-case phrases AiSensy or Meta use for it. */
  phrases: readonly string[];
}

/** Most specific first: the first whose phrase matches wins. */
export const KNOWN_FAILURES: readonly KnownFailure[] = [
  { code: '131048', phrases: ['spam rate limit'] },
  { code: '130429', phrases: ['rate limit'] },
  { code: '130472', phrases: ['experiment'] },
  { code: '131026', phrases: ['undeliverable'] },
  {
    code: '131030',
    phrases: ['not in allowed list', 'allowed list', 'allowlist'],
  },
  { code: '131042', phrases: ['eligibility', 'payment issue'] },
  { code: '131047', phrases: ['re-engagement', '24 hours have passed'] },
  {
    code: '131049',
    phrases: ['healthy ecosystem', 'ecosystem engagement', 'unhealthy system activity'],
  },
  { code: '131050', phrases: ['stopped marketing', 'opted out of marketing'] },
  { code: '132000', phrases: ['param count mismatch', 'parameter count'] },
  {
    code: '132001',
    phrases: ['template does not exist', 'template name does not exist'],
  },
  { code: '132015', phrases: ['template is paused', 'paused'] },
  { code: '132016', phrases: ['template is disabled', 'disabled'] },
];

const BY_CODE = new Map(KNOWN_FAILURES.map((failure) => [failure.code, failure]));

/** The known code a failure is, from its code first and its words second; '' when it is none of them. */
export function resolveFailureCode(code: string, reason: string): string {
  const digits = code.trim().replaceAll(/\D/g, '');
  if (BY_CODE.has(digits)) return digits;
  const words = reason.toLowerCase();
  if (!words) return '';
  const fromText = /\b(13\d{4})\b/.exec(words)?.[1];
  if (fromText && BY_CODE.has(fromText)) return fromText;
  return KNOWN_FAILURES.find((failure) => failure.phrases.some((phrase) => words.includes(phrase)))?.code ?? '';
}
